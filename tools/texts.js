"use strict";
/* Где лежат тексты учебников: распознанные сканы (history-ocr-txt) и текстовые слои PDF (history-pdf-txt) */
const T = "C:/Users/lisso/AppData/Local/Temp";
const OCR = T + "/history-ocr-txt/";
const TXT = T + "/history-pdf-txt/";
module.exports = {
  FILES: {
    v5: [OCR + "v5.txt"], v6: [OCR + "v6.txt"], v7: [OCR + "v7.txt"], v8: [OCR + "v8.txt"],
    v10: [TXT + "10-1914-1945/full.txt"], v11: [TXT + "11-vseob/full.txt"], v9: [TXT + "9-novoe-xix/full.txt"],
    r6: [OCR + "r6-1.txt", OCR + "r6-2.txt"], r7: [OCR + "r7-1.txt", OCR + "r7-2.txt"],
    r8: [OCR + "r8-1.txt", OCR + "r8-2.txt"], r9: [OCR + "r9-1.txt", OCR + "r9-2.txt"],
    r10: [TXT + "rossiya-10/full.txt"], r11: [require("path").join(__dirname, "..", "sources", "cold-war-russia-text.md")]
  }
};
