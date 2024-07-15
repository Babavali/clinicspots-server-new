const translate = require("@iamtraction/google-translate");
async function translationReq(body) {
  try {
    //console.log(body);
    //Translate text parts
    if (!Array.isArray(body.body)) {
      const translatedText = await translate(body.body, {
        to: body.code,
      });
      return translatedText.text;
    }
    const translatedParts = await Promise.all(
      body.body.map(async (part) => {
        if (part.startsWith("<") || part.includes("https")) {
          // Preserve HTML tags
          return part;
        } else {
          // Translate text
          const translatedText = await translate(part, { to: body.code });
          return translatedText.text;
        }
      })
    );

    //Join translated parts back into HTML
    const translatedHTML = translatedParts.join("");
    return translatedHTML;
  } catch (error) {
    console.error("ERROR => ", error);
  }
}

module.exports = translationReq;
