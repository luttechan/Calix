import { Method } from "../kit";
export function SyntaxHelp() {
  return (
    <Method title="수식 입력법">
      <p>
        <code>2x</code>, <code>x^2</code>, <code>sqrt(2)</code>,{" "}
        <code>1.5e-3</code>을 쓸 수 있습니다. 분모 전체를 괄호로 묶으세요. 예를
        들어 <code>1/(2x)</code>입니다.
      </p>
      <p>
        상수 <code>pi, e, tau, phi, g0, hp, c0, kb, na, qe</code>
      </p>
      <p>
        <code>ln(x)</code>는 자연로그, <code>log(x)</code>는 상용로그,{" "}
        <code>log(x,b)</code>는 밑이 b인 로그입니다.{" "}
        <code>sinc(x)=sin(x)/x</code>입니다.
      </p>
      <p>
        <code>
          sin cos tan asin acos atan atan2 sinh cosh tanh abs exp root cbrt
          floor ceil min max ncr npr mod
        </code>
      </p>
    </Method>
  );
}
