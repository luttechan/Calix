import { messages } from "./messages";
import { messagesZh } from "./messagesZh";
import { academicMessages } from "./academicMessages";
import { nutritionMessages } from "./nutritionMessages";
import { researchMessages } from "./researchMessages";
import { glassMessages } from "./glassMessages";
import { scheduleMessages } from "./scheduleMessages";
import { guideMessages } from "./guideMessages";
import { auroraMessages } from "./auroraMessages";
import type { Language } from "./i18n";

export function translate(key: string, language: Language) {
  const chinese = language === "zh-Hans" || language === "zh-Hant";
  const catalogue = chinese ? messagesZh : messages;
  let message = key;
  const column = language === "en" || language === "zh-Hans" ? 0 : 1;
  if (Object.hasOwn(catalogue, key)) message = catalogue[key][column];
  else if (Object.hasOwn(guideMessages, key)) message = guideMessages[key][column + (chinese ? 2 : 0)];
  else if (Object.hasOwn(auroraMessages, key)) message = auroraMessages[key][column + (chinese ? 2 : 0)];
  else if (Object.hasOwn(scheduleMessages, key)) message = scheduleMessages[key][column + (chinese ? 2 : 0)];
  else if (Object.hasOwn(glassMessages, key)) message = glassMessages[key][column + (chinese ? 2 : 0)];
  else if (Object.hasOwn(academicMessages, key)) message = academicMessages[key][column + (chinese ? 2 : 0)];
  else if (Object.hasOwn(researchMessages, key)) message = researchMessages[key][column + (chinese ? 2 : 0)];
  else if (Object.hasOwn(nutritionMessages, key)) message = nutritionMessages[key][column + (chinese ? 2 : 0)];
  return message;
}
