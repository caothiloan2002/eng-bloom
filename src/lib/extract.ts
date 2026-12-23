import "server-only";

export async function extractText(name: string, buf: Buffer): Promise<string> {
  if (name.toLowerCase().endsWith(".docx")) {
    const mammoth = await import("mammoth");
    return (await mammoth.extractRawText({ buffer: buf })).value;
  }
  if (name.toLowerCase().endsWith(".pdf")) {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(buf));
    return (await extractText(pdf, { mergePages: true })).text;
  }
  throw new Error("Only .docx and .pdf files are supported");
}
