const freeKnexConnection = require("./freeKnexConnection");
import _ from "lodash";
import { ENTITY } from "../enums/entity.enum";
import axios from "axios";
const sendTranslationRequest = require("./translationReq");

export async function translateBlogs(url: string, retryCount = 0) {
  const MAX_RETRIES = 5;
  try {
    const docKeyword = {
      ar: "دكتور",
      fr: "docteur",
      de: "DR.",
      tr: "doktor",
      bn: "ডাঃ",
      ru: "доктор",
      hi: "डॉ.",
      es: "El dr",
      te: "డా",
      ta: "டாக்டர்",
    };
    // console.log("Requesting URL :", url);
    let blogResponse: any = await axios.get(
      `https://newapi.clinicspots.com/api/site${url}`,
      {
        headers: {
          "X-PUBLIC-URL": `https://www.clinicspots.com${url}`,
        },
      }
    );
    if (blogResponse.data.data) {
      blogResponse = blogResponse.data.data;
      const parts = blogResponse.blog.body
        .split(/(<[^>]+>)/)
        .filter((part) => part !== "");
      const languageCodes = [
        "ar",
        "fr",
        "de",
        "tr",
        "bn",
        "ru",
        "hi",
        "es",
        "te",
        "ta",
      ];
      for (const code of languageCodes) {
        const blog = _.cloneDeep(blogResponse);
        const translation = await freeKnexConnection
          .select("*")
          .from("blog_page_translation")
          .where("blog_page_translation.translatable_id", "=", blog.blog.id)
          .andWhere("blog_page_translation.translatable_type", "=", "Blog")
          .andWhere("blog_page_translation.language_code", "=", code);

        if (translation.length === 0) {
          let body: any[] = [];
          let start = 0;
          let end = 10;
          let part;
          while (true) {
            part = parts.slice(start, end);
            if (part.length === 0) {
              break;
            }
            part = await sendTranslationRequest({ body: part, code });
            body.push(part);
            start += 10;
            end += 10;
          }
          blog.blog.body = body.join("");
          blog.blog.title = await sendTranslationRequest({
            body: blog.blog.title,
            code,
          });
          blog.blog.description = await sendTranslationRequest({
            body: blog.blog.description,
            code,
          });
          if (blog.blog.author.full_name) {
            blog.blog.author.full_name = `${docKeyword[code]} ${(
              await sendTranslationRequest({
                body: blog.blog.author.full_name
                  .replace("Dr. ", "")
                  .replace(/\./g, "")
                  .replace(/ /g, "-"),
                code: code,
              })
            ).replace(/-/g, " ")}`;
          }
          if (blog.blog.medical_reviewer.full_name) {
            blog.blog.medical_reviewer.full_name = `${docKeyword[code]} ${(
              await sendTranslationRequest({
                body: blog.blog.medical_reviewer.full_name
                  .replace("Dr. ", "")
                  .replace(/\./g, "")
                  .replace(/ /g, "-"),
                code: code,
              })
            ).replace(/-/g, " ")}`;
          }
          if (blog.blog.medical_reviewer.bio) {
            blog.blog.medical_reviewer.bio = await sendTranslationRequest({
              body: blog.blog.medical_reviewer.bio,
              code,
            });
          }
          blog.parent_child_blogs = await Promise.all(
            blog.parent_child_blogs.map(async (childBlogs) => {
              childBlogs.title = await sendTranslationRequest({
                body: childBlogs.title,
                code,
              });
              childBlogs.description = await sendTranslationRequest({
                body: childBlogs.description,
                code,
              });
              return childBlogs;
            })
          );
          if (blog.related_cost_pages?.label) {
            blog.related_cost_pages.label = await sendTranslationRequest({
              body: blog.related_cost_pages.label,
              code,
            });
          }
          blog.internal_linkings = await Promise.all(
            blog.internal_linkings.map(async (links) => {
              if (links.label) {
                links.label = await sendTranslationRequest({
                  body: links.label,
                  code,
                });
              }
              return links;
            })
          );
          if (blog.related_questions?.label) {
            blog.related_questions.label = await sendTranslationRequest({
              body: blog.related_questions.label,
              code,
            });
            blog.related_questions.questions = await Promise.all(
              blog.related_questions.questions.map(async (question) => {
                question.body = await sendTranslationRequest({
                  body: question.body,
                  code,
                });
                if (question.top_answer.body) {
                  let part = question.top_answer.body
                    .split(/(<[^>]+>)/)
                    .filter((part) => part !== "");
                  question.top_answer.body = await sendTranslationRequest({
                    body: part,
                    code,
                  });
                }
                if (question.top_answer.author.author_type) {
                  question.top_answer.author.author_type =
                    await sendTranslationRequest({
                      body: question.top_answer.author.author_type,
                      code,
                    });
                }
                if (question.top_answer.author.full_name) {
                  question.top_answer.author.full_name = `${
                    docKeyword[code]
                  } ${(
                    await sendTranslationRequest({
                      body: question.top_answer.author.full_name
                        .replace("Dr. ", "")
                        .replace(/\./g, "")
                        .replace(/ /g, "-"),
                      code: code,
                    })
                  ).replace(/-/g, " ")}`;
                }
                return question;
              })
            );
          }
          await freeKnexConnection("blog_page_translation").insert({
            translatable_id: blog.blog.id,
            translatable_type: _.startCase(ENTITY.BLOG.toLowerCase()),
            translation: blog,
            language_code: code,
            url: blog.blog.url,
            created_at: new Date(),
            updated_at: new Date(),
          });
          // console.log(`${code}:${blog.blog.id}`);
        }
      }
    }
  } catch (error: any) {
    console.error("ERROR => ", error.message);
    if (retryCount < MAX_RETRIES) {
      setTimeout(() => {
        translateBlogs(url, retryCount + 1);
      }, 10000);
    }
  }
}
