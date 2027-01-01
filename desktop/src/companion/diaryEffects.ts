import { DialoguePlayer, soundEnabled, rememberSound, type Spot } from "./dialogueAudio";

// The same stable page/block coordinates used for bookmarks. Only episode 1.
const actions: Partial<Record<string, Spot>> = {
  "0.13": "cutlery", // 클로네는 입에 넣으려던 숟가락을 내려놓았다
  "1.9": "type", // 클로네는 공지 하단의 의견 작성란에 15분
  "1.12": "tap", // 옆에서 자기 단말기를 들여다보던 리제트가
  "2.0": "corridor", // 사흘 뒤. 클로네는 출근길 엘리베이터 안에
  "2.10": "lift", // 딩동. 문이 열리자마자 클로네는 복도로 뛰
  "2.15": "slam", // 클로네가 뜯어 온 포스터를 책상 위에 내리
  "2.16": "poster", // 리제트는 구겨진 포스터를 양손으로 정성스럽
  "3.5": "open", // 리제트가 결재 완료 문서를 보여 주었다.
  "3.25": "shuffle", // 클로네는 사진첩을 열어 한참을 뒤적였다.
  "3.31": "page", // 다시 사진첩을 넘겼다. 그러다가 클로네가
  "4.9": ["cup", 0.85], // 식당에 들어갔더니 평소에는 인사를 해도 제
  "4.18": "tray", // 잠시 후 리제트가 쟁반을 들고 맞은편에 앉
  "5.17": "envelope", // 리제트는 품에서 몇 번 접은 종이를 꺼냈다
  "7.0": "radio", // 오후 7시 10분. 리제트가 단상에 올라
  "7.2": "claps", // 짝짝짝짝짝.
  "7.7": ["away", 0.75, 1.18], // 클로네가 단상 아래에서 걸어 올라왔다.
  "7.10": "smash", // 객석에서 그릇 하나가 깨졌다.
  "7.13": "ovation", // 짝짝짝짝짝짝짝짝짝!!
  "7.21": "release", // 리제트가 옆에서 마이크를 빼앗았다.
  "7.23": "applause", // 박수가 터져 나왔다. 그러다 뒷자리에서 누
  "9.14": ["tap", 0.69, 0.82], // 사장은 안경을 벗었다.
  "10.20": "pin", // 클로네는 리제트의 머리핀을 똑바로 고쳐 주
  "10.28": "door", // 그때 사장실 문이 열렸다.
  "10.51": "latch", // 두 사람이 인사를 마치고 나가려던 순간 리
};
export const diaryCue = (page: number, block: number) => actions[page + "." + block];

export function diaryEffects(t: (label: string) => string) {
  const player = new DialoguePlayer();
  const button = document.createElement("button");
  button.type = "button";
  button.className = "lr-sound";
  const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.setAttribute("viewBox","0 0 24 24");
  svg.setAttribute("aria-hidden","true");
  const path = document.createElementNS(svg.namespaceURI,"path");
  svg.append(path);
  button.append(svg);
  let enabled = false;
  const update = (on: boolean) => {
    enabled = on;
    if (!on) player.close();
    button.title = t(on ? "소리 끄기" : "소리 켜기");
    button.setAttribute("aria-label", button.title);
    path.setAttribute("d", "M3 9H7L12 5V19L7 15H3Z " + (on
      ? "M16 8.5Q19.4 12 16 15.5M18.8 5.5Q25 12 18.8 18.5"
      : "M16 9.5L21 14.5M21 9.5L16 14.5"));
  };
  button.onclick = () => {
    update(!enabled);
    rememberSound(enabled);
  };
  return {
    button,
    open() { update(soundEnabled()); },
    next(page: number, block: number) {
      if (enabled) player.next(diaryCue(page, block));
    },
    ready() { return !enabled || player.lettersReady(); },
    tick(speaker: string, unit: string, index: number) {
      if (enabled) player.tick(speaker,unit,index);
    },
    stopLetters() { player.stopLetters(); },
    silence() { player.silence(); },
    close() { player.close(); },
  };
}
