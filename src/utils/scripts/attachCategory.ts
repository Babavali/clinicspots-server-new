import { default as axios } from "axios";
import Connection from "./connection";

export async function attachQuestionCategory(question) {
  try {
    let categories = await Connection.select("*")
      .from("categories")
      .where("categories.id", "!=", 60);
    categories = categories.map((category) => category.name);

    const customPrompt = `Title: ${question.title}
            Categories: ${categories}
            Question: ${question.body}
            Please identify the category to which this question belongs. The category name should be one of the following:${categories.join(
              ", "
            )}.Provide only category name in response and nothing else.
            Note: Provide exact category name.Don't correct any spelling mistakes.Give category name as it is.No modifications should be made to category name.`;
    const response = await axios.post(
      "https://api.openai.com/v1/chat/completions",
      {
        model: "gpt-3.5-turbo",
        messages: [
          { role: "system", content: "You are a helpful assistant." },
          { role: "user", content: customPrompt },
        ],
      },
      {
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.CHATGPT_API_KEY}`,
        },
      }
    );
    const category = response.data.choices[0].message.content;
    const categoryId = await Connection.select("id")
      .from("categories")
      .where("categories.name", "=", category);
    if (categoryId) {
      await Connection("question_category").insert({
        category_id: categoryId[0].id,
        question_id: question.id,
        created_at: new Date(),
        updated_at: new Date(),
      });
      console.log(`${question.id}:${category}`);
    }
    let doctors;
    if (categoryId[0].id === 22) {
      doctors = [42716, 27, 2860, 57014];
    } else if (categoryId[0].id === 45) {
      doctors = [42716, 27, 3415];
    } else if (categoryId[0].id === 57) {
      doctors = [27];
    } else if (categoryId[0].id === 1) {
      doctors = [54263, 63921, 50993];
    } else if (categoryId[0].id === 23) {
      doctors = [8784, 18686, 68250, 68243];
    } else if (categoryId[0].id === 32) {
      doctors = [1730];
    } else if (categoryId[0].id === 21) {
      doctors = [1730];
    } else if (categoryId[0].id === 39) {
      doctors = [64919];
    } else if (categoryId[0].id === 28) {
      doctors = [36256, 63443, 44615, 51472];
    } else if (categoryId[0].id === 20) {
      doctors = [36256, 10929, 44615, 51472];
    } else if (categoryId[0].id === 13) {
      doctors = [11264];
    } else if (categoryId[0].id === 6) {
      doctors = [74716, 5410];
    } else if (categoryId[0].id === 10) {
      doctors = [3814, 47165, 75393, 74721];
    } else if (categoryId[0].id === 30) {
      doctors = [13526];
    } else if (categoryId[0].id === 43) {
      doctors = [49740];
    } else if (categoryId[0].id === 33) {
      doctors = [52084];
    } else if (categoryId[0].id === 26) {
      doctors = [63617];
    } else if (categoryId[0].id === 36) {
      doctors = [58002];
    } else if (categoryId[0].id === 42) {
      doctors = [32175];
    } else if (categoryId[0].id === 9) {
      doctors = [69570];
    } else if (categoryId[0].id === 56) {
      doctors = [52987];
    } else if (categoryId[0].id === 48) {
      doctors = [75123, 6731];
    }
    if (doctors?.length > 0) {
      const doctorId = doctors[Math.floor(Math.random() * doctors.length)];
      await Connection("answers")
        .where({
          question_id: question.id,
        })
        .update({
          author_id: doctorId,
          author_type: "Doctor",
          updated_at: new Date(),
        });
    }
  } catch (error) {
    setTimeout(() => attachQuestionCategory(question), 5000);
    console.log(error);
  }
}
