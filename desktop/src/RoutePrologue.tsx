import type { Ref } from "react";
import { ChevronsRight } from "lucide-react";
import { t } from "./i18n";
import "./route-prologue.css";

// The folios are original Latin. Only the closing epigraphs are quotations.
// https://www.thelatinlibrary.com/ovid/ovid.met2.shtml 295, 298–299
// https://www.thelatinlibrary.com/ovid/ovid.met1.shtml 21–22
const folios = {
  ashes: {
    book:"I", title:"De fine mundi", word:"IGNIS",
    lines:[
      "Ultimo die nulla fuit umbra. Sol, qui per tot saecula horas distinxerat, in eodem caeli loco constitit. Nec ad occasum flectebat iter nec ad ortum redibat.",
      "Primum in summis montibus nivem quaesivimus. Deinde in vallibus amnes. Iam etiam in puteis, unde aquam haurire solebamus, sidera per diem apparebant.",
      "Arbores fructus suos ante tempus demiserunt. In hortis desertis folia sine vento cadebant. Quod heri mare fuerat, hodie via erat. Per eam nemo rediit.",
      "Ad vesperum litterae in tabulis ardere coeperunt. Nondum ad nos pervenerat flamma. Unus ex omnibus libris supererat, quem sub veste tenebam.",
      "Cum autem ad ultimam paginam venissemus, ne nomen quidem nostrum legere poteramus. In media charta vestigium parvi seminis erat."
    ],
    quote:"Fumat uterque polus!", source:"OVIDIVS  /  MET. II, 295"
  },
  void: {
    book:"II", title:"De reditu ad chaos", word:"CHAOS",
    lines:[
      "Rupto caeli foedere, quae longissime inter se distabant ad unum locum ferebantur. Ipsa quoque intervalla, quibus cursus astrorum metiri solebamus, perierunt.",
      "Non iam summum ab imo, non iam procul a prope discerni poterat. Quidquid in terra sepultum erat inter sidera pendebat. Sidera autem sub pedibus nostris erant.",
      "Quis tum diem numeraret? Quis horam indicaret, cum neque sol oriretur neque umbra moveretur? Extrema nox initium suum attigit.",
      "Omnes viae ad eundem locum ducebant. Ibi, ubi neque locus neque tempus erat, tenuissimum lumen mansit. Ad illud manus porreximus.",
      "Et inter digitos nostros tantum spatii relictum est quantum uni semini satis esset."
    ],
    quote:"Si freta, si terrae pereunt, si regia caeli, in chaos antiquum confundimur!", source:"OVIDIVS  /  MET. II, 298–299"
  },
  light: {
    book:"III", title:"De origine lucis", word:"LUX",
    lines:[
      "Ex illo mundo nihil praeter unum semen ad nos pervenerat. Id in ultima pagina libri inveneramus, ubi nomina nostra olim scripta erant.",
      "Quo illud ferremus? Nusquam terra apparebat. Nec erat adhuc caelum, unde imber in agros caderet, nec hora qua serere liceret.",
      "Librum aperuimus. Litterae interierant. Flumen autem, quod puer in margine pinxeram, adhuc inter duas ripas currebat.",
      "Sub arbore, cuius iam ne umbra quidem supererat, duo sedebamus. Alter librum tenebat, alter fructum in duas partes dividebat.",
      "Diu illam paginam spectavimus. Deinde clausimus librum et exspectavimus. Super aquas adhuc tenebrae erant."
    ],
    // Nova Vulgata, Genesis 1:3
    quote:"Dixitque Deus: “Fiat lux”. Et facta est lux.", source:"GENESIS  /  I, 3"
  }
};
export type Folio = keyof typeof folios;
export function Prologue({id,advance,buttonRef}:{id:Folio;advance:()=>void;buttonRef:Ref<HTMLButtonElement>}) {
  const f=folios[id];
  return <div className="voyage-liber" data-book={id} lang="la">
    <div className="liber-leaf" aria-hidden>
      <header>CALIX <span>LIBER {f.book}</span></header>
      <h2>{f.title}</h2>
      {f.lines.map(line=><p key={line}>{line}</p>)}
    </div>
    <div className="liber-word" aria-hidden>{f.word}</div>
    <figure><blockquote>{f.quote}</blockquote><figcaption>{f.source}</figcaption></figure>
    <button type="button" ref={buttonRef} onClick={advance} aria-label={t("건너뛰기")}><ChevronsRight size={20}/></button>
  </div>;
}
