"""FSRS coaching. All projections and fits come from Anki's Rust scheduler."""
from __future__ import annotations

from datetime import date, datetime, timezone
import math

from anki import scheduler_pb2
from anki.errors import InvalidInput

if __package__:
    from .decktools import STALE, stamp, all_presets, integer, real, set_fields
    from .profiles import Problem, require
else:
    from decktools import STALE, stamp, all_presets, integer, real, set_fields
    from profiles import Problem, require

OPERATIONS = {"memoryWork", "memoryFit", "memoryEvaluate", "memorySimulate", "memoryTarget"}


def weights(cfg):
    return list(cfg.fsrs_params_6 or cfg.fsrs_params_5 or cfg.fsrs_params_4)


def set_weights(cfg, value):
    require(isinstance(value,list) and len(value) in (0,21), "FSRS 6에는 매개변수 21개가 필요합니다.")
    for key in (cfg.fsrs_params_6, cfg.fsrs_params_5, cfg.fsrs_params_4):
        del key[:]
    cfg.fsrs_params_6.extend(real(x,-1000,1000) for x in value)


def search_for(field, value):
    escaped = value.replace("\\","\\\\").replace('"','\\"')
    return f'{field}:"{escaped}" -is:suspended'


def cutoff(text):
    if not text:
        return 0
    try:
        d = date.fromisoformat(text)
        return int(datetime(d.year,d.month,d.day,tzinfo=timezone.utc).timestamp()*1000)
    except (ValueError,TypeError):
        raise Problem("학습 기록의 시작일을 확인하세요.") from None


def fit_config(backend, cfg, data, default_search):
    steps, elapsed = 0, 0
    for delay in cfg.relearn_steps:
        elapsed += delay
        if elapsed >= 1440:
            break
        steps += 1
    start = cutoff(data.get("since",cfg.ignore_revlogs_before_date))
    fit_search = cfg.param_search or default_search
    result = backend.compute_fsrs_params(search=fit_search, current_params=weights(cfg),
                ignore_revlogs_before_ms=start, num_of_relearning_steps=steps, health_check=True)
    if not result.fsrs_items:
        return dict(enough=False,items=0)
    values = list(result.params)
    return dict(enough=True, items=result.fsrs_items, params=values, same=values==weights(cfg),
                healthy=result.health_check_passed if result.HasField("health_check_passed") else None)


def forecast_request(col, q, cfg, data, deck_search):
    limits = q.current_deck.limits
    def effective(kind, n):
        value=data.get("limits",{}).get(kind,"auto")
        if value=="auto":
            return getattr(limits,kind) if limits.HasField(kind) else n
        return n if value is None else integer(value,0,9999)
    span=integer(data.get("days",30),7,366)
    percent=integer(data.get("percent"),70,99)
    msg=scheduler_pb2.SimulateFsrsReviewRequest(params=weights(cfg),
        desired_retention=percent/100, deck_size=0, days_to_simulate=span,
        new_limit=effective("new",cfg.new_per_day),review_limit=effective("review",cfg.reviews_per_day),
        max_interval=cfg.maximum_review_interval, search=deck_search,
        new_cards_ignore_review_limit=q.new_cards_ignore_review_limit,
        easy_days_percentages=cfg.easy_days_percentages,review_order=cfg.review_order,
        historical_retention=cfg.historical_retention,learning_step_count=len(cfg.learn_steps),
        relearning_step_count=len(cfg.relearn_steps))
    if not cfg.leech_action and cfg.leech_threshold:
        msg.suspend_after_lapse_count=cfg.leech_threshold
    return msg


def forecast(col, q, cfg, action, data, deck_search):
    backend=col._backend
    if not col.find_cards(deck_search):
        return dict(empty=True)
    msg=forecast_request(col,q,cfg,data,deck_search)
    if (action=="memoryTarget"):
        value=backend.compute_optimal_retention(msg)
        require(math.isfinite(value) and 0 < value <= 1, "예측하려면 학습 기록이 더 필요합니다.")
        return dict(target=max(70,min(99, round(value*100))))
    result=backend.simulate_fsrs_review(msg)
    return dict(reviews=list(result.daily_review_count),new=list(result.daily_new_count),
                seconds=[round(n,2) for n in result.daily_time_cost])


def analyze(col,action,data):
    did=integer(data.get("deck"),1)
    deck=col.decks.get(did,default=False)
    require(deck and not deck["dyn"], STALE)
    q=col.decks.get_deck_configs_for_update(did)
    require(stamp(all_presets(q))==data.get("version"), STALE)
    pid=integer(data.get("preset"),1)
    chosen=next((p.config for p in q.all_config if p.config.id==pid),None)
    require(chosen, STALE)
    cfg=chosen.config
    set_fields(cfg,data.get("changes",{}))
    if "weights" in data:
        set_weights(cfg,data["weights"])
    by_preset=search_for("preset",chosen.name)
    by_deck=search_for("deck",deck["name"])
    backend=col._backend
    try:
        if action=="memoryFit":
            return fit_config(backend,cfg,data,by_preset)
        if action=="memoryEvaluate":
            result=backend.evaluate_params_legacy(params=weights(cfg),search=cfg.param_search or by_preset,
                ignore_revlogs_before_ms=cutoff(data.get("since",cfg.ignore_revlogs_before_date)))
            require(math.isfinite(result.rmse_bins) and math.isfinite(result.log_loss), "학습 기록이 더 필요합니다.")
            return dict(enough=True,loss=result.log_loss,error=result.rmse_bins)
        if action=="memoryWork":
            points=backend.get_retention_workload(w=weights(cfg),search=by_deck)
            return dict(cost={str(k):v for k,v in points.items() if math.isfinite(v) and v>0})
        return forecast(col,q,cfg,action,data,by_deck)
    except InvalidInput as exc:
        if action in {"memoryFit","memoryEvaluate"} and (
            "insufficient" in str(exc).lower() or "history" in str(exc).lower() or "부족" in str(exc)):
            return dict(enough=False,items=0)
        raise Problem("이 기록으로는 계산할 수 없습니다. 학습 기록과 덱 설정을 확인하세요.") from None
