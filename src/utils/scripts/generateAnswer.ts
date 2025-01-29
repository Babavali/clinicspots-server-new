import { default as axios } from "axios";
import knexConnection from "./knexConnection";
import { attachQuestionCategory } from "./attachCategory";
import config from "../../config";
// import { format } from "date-fns";

export async function generateAnswer(question) {
  try {
    while (true) {
      let flag = 0;
      let humanizedResponse;
      while (flag === 0) {
        // let questionList: any = [];
        // questions = await Connection.select("*")
        //   .from("questions")
        //   .where("questions.created_at", "<=", "2024-04-13 00:00:00")
        //   .orderBy("questions.created_at", "desc")
        //   .limit(limit)
        //   .offset(offset);
        // await Promise.all(
        //   questions.map(async (question: any) => {
        //     const answers = await Connection.select("*")
        //       .from("answers")
        //       .where("answers.question_id", "=", question.id);
        //     if (answers.length === 0) {
        //       questionList.push(question);
        //     }
        //   })
        // );
        // if (questionList.length === 0) {
        //   flag = 1;
        // } else {
        //   await Promise.all(
        //     questionList.map(async (question) => {
        const titlePrompt = `Create a SEO optimized title for the medical query ${question.body}. The title length should be under 9 words. The title should be in question format. The title should sound like a person asking a question. There must be no ":" to be used in the title. The tone of the title should be in first person. Include important keywords from the medical query.`;
        const customPrompts = `Generate a detailed, professional, and reassuring medical response to the query ${question.body} in 100-120 words. The response should clearly explain symptoms, causes, and solutions in simple, easy-to-understand language without repeating any words from the query. Ensure the tone is conversational and encouraging, avoiding fear-inducing language, slang, grammatical errors, or repetitive phrases. Provide actionable advice while maintaining clarity and avoiding unnecessary complexity. If needed, include a gentle recommendation to consult a doctor, emphasizing the importance of professional care. The answer should reflect the perspective of a highly trained health professional or doctor, offering direct, fact-based, and comforting guidance aimed at addressing the concern effectively. If the question is in Hinglish, respond in Hinglish, and if it’s in English, respond in English. Make the answer in a maximum of 100 words. Don't exceed the limit and don't degrade the quality of the answer.`;
        //const customPrompts = `Assume you are a doctor. Answer the medical query ${question.body} like a doctor would. The answer should be in detail with facts. Include symptoms, it's causes and the solution. Keep the language very simple. It should be understandable by someone in 8'th grade. Use extremely simple words throughout the answer. The tone of the answer should be conversational and advising. The answer should not include sentences like "See a doctor" or "Consult a doctor" as the person answering the question itself is a doctor.The number of words in the answer must be between 60 to 90`;
        const response = await axios.post(
          "https://api.openai.com/v1/chat/completions",
          {
            model: "gpt-4o-mini",
            messages: [
              { role: "system", content: "You are a helpful assistant." },
              { role: "user", content: customPrompts },
            ],
          },
          {
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${config.chatgpt.api_key}`,
            },
          }
        );
        try {
          humanizedResponse = await axios.post(
            "https://us-central1-aiseo-official.cloudfunctions.net/newApiFree",
            {
              type: "bypass_ai_new_claude",
              uid: "za52QgcqlZJF0gp7KEdz",
              pid: "lC53NngzPdqolwFxUNG0",
              data: {
                prompt:
                  response.data.choices[0].message.content.includes("<p>") &&
                  response.data.choices[0].message.content.includes("</p>")
                    ? `${response.data.choices[0].message.content}`
                    : `<p>${response.data.choices[0].message.content}</p>`,
                standardGoals: {
                  contentFocus: "Informational",
                  engagementLevel: "Medium",
                  tone: "Neutral",
                  clarity: "Clear",
                  languageComplexity: "Simple",
                },
                shortenGoals: {
                  length: "Short",
                  tone: "Neutral",
                  languageComplexity: "Simple",
                  audience: "General",
                },
                expandGoals: {
                  length: "Expanded",
                  tone: "Neutral",
                  languageComplexity: "Simple",
                  clarity: "Clear",
                  depth: "Intermediate",
                },
                simplifyGoals: {
                  contentClarity: "Simplified",
                  tone: "Neutral",
                  language: "Basic",
                  readability: "Reader-friendly",
                },
                improveWritingGoals: {
                  tone: "Neutral",
                  clarity: "Clear",
                  style: "Polished",
                  audience: "General",
                },
                source: "EN-US",
                target: "EN-US",
              },
              logs: 0,
            },
            {
              headers: {
                "Content-Type": "application/json",
              },
            }
          );
        } catch (e) {
          console.log(e);
          continue;
        }

        if (
          humanizedResponse.data.data &&
          humanizedResponse.data.data.includes("<p>") &&
          humanizedResponse.data.data.includes("</p>")
        ) {
          await knexConnection("answers").insert({
            body: response.data.choices[0].message.content,
            question_id: question.id,
            status_id: 3,
            created_at: new Date(),
            updated_at: new Date(),
          });
          const titleResponse = await axios.post(
            "https://api.openai.com/v1/chat/completions",
            {
              model: "gpt-3.5-turbo",
              messages: [
                {
                  role: "system",
                  content: "You are a helpful assistant.",
                },
                { role: "user", content: titlePrompt },
              ],
            },
            {
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${config.chatgpt.api_key}`,
              },
            }
          );
          await knexConnection("questions")
            .where({
              id: question.id,
            })
            .update({
              title: titleResponse.data.choices[0].message.content.replace(
                /"/g,
                ""
              ),
              updated_at: new Date(),
            });
          flag = 1;
        }

        const updatedQuestion = await knexConnection
          .select("*")
          .from("questions")
          .where("questions.id", "=", question.id);
        attachQuestionCategory(updatedQuestion[0]);
        // })
        //       );
        if (flag === 1) return humanizedResponse.data.data;
        return response.data.choices[0].message.content;
      }
    }
    //   offset += limit;
    //   if (questions.length === 0) {
    //     break;
    //   }
    // }
  } catch (error: any) {
    setTimeout(() => {
      generateAnswer(question);
    }, 300000);
    console.error("ERROR => ", error.message);
  }
}
