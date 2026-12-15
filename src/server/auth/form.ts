export async function readForm(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/x-www-form-urlencoded" || !request.body)
    return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let length = 0, text = "";
  while (true) {
    const {value,done} = await reader.read();
    if (done) return new URLSearchParams(text+decoder.decode());
    length += value.byteLength;
    if (length>8192) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value,{stream:true});
  }
}
