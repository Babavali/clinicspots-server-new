import axios from "axios";

export async function getTranslatedText(value, code) {
  try {
    const response = await axios.post(
      "https://translate.clinicspots.com/api/translate",
      {
        text: value,
        from: "en",
        to: code,
      }
    );

    return response.data.result;
  } catch (error) {
    throw error;
  }
}
