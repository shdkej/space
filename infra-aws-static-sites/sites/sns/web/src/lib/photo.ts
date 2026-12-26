const MAX_EDGE = 1600;

/** 긴 변 1600px JPEG로 줄여 base64로 돌려준다. 브라우저가 읽지 못하는 형식이면 예외가 난다. */
export async function shrinkPhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("canvas");
    // JPEG에는 투명이 없어 검게 바뀌지 않도록 흰 바탕을 깐다
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.86).split(",")[1];
  } finally {
    bitmap.close();
  }
}
