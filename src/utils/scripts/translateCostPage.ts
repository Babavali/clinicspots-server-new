const freeKnexConnection = require("./freeKnexConnection");
import _ from "lodash";
import { ENTITY } from "../enums/entity.enum";
import axios from "axios";
const translationRequest = require("./translationReq");

export async function translateCostPage(costPageUrl: any, retryCount = 0) {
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
    // console.log("Requesting URL :", costPageUrl);
    let costPageResponse = (
      await axios.get(`https://newapi.clinicspots.com/api/site${costPageUrl}`, {
        headers: {
          "X-PUBLIC-URL": `https://www.clinicspots.com${costPageUrl}`,
        },
      })
    ).data.data;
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
      const costPage = _.cloneDeep(costPageResponse);
      const translation = await freeKnexConnection
        .select("*")
        .from("cost_page_translation")
        .where("cost_page_translation.translatable_id", "=", costPage.id)
        .andWhere("cost_page_translation.translatable_type", "=", "Cost")
        .andWhere("cost_page_translation.language_code", "=", code)
        .andWhere("cost_page_translation.url", "=", costPage.url);

      if (translation.length === 0) {
        costPage.title = await translationRequest({
          body: costPage.title,
          code,
        });
        if (costPage.description) {
          costPage.description = await translationRequest({
            body: costPage.description,
            code,
          });
        }
        costPage.page_heading = await translationRequest({
          body: costPage.page_heading,
          code,
        });
        if (costPage.entities.service) {
          costPage.entities.service = await translationRequest({
            body: costPage.entities.service,
            code,
          });
        }
        if (costPage.entities.city) {
          costPage.entities.city = await translationRequest({
            body: costPage.entities.city,
            code,
          });
        }
        if (costPage.entities.country) {
          costPage.entities.country = await translationRequest({
            body: costPage.entities.country,
            code,
          });
        }
        if (costPage.service_info_page_link?.label) {
          costPage.service_info_page_link.label = await translationRequest({
            body: costPage.service_info_page_link.label,
            code,
          });
        }
        if (costPage.doctor_listing_page_link?.label) {
          costPage.doctor_listing_page_link.label = await translationRequest({
            body: costPage.doctor_listing_page_link.label,
            code,
          });
        }
        if (costPage.hospital_listing_page_link?.label) {
          costPage.hospital_listing_page_link.label = await translationRequest({
            body: costPage.hospital_listing_page_link.label,
            code,
          });
        }
        if (costPage.question_listing_page_link?.label) {
          costPage.question_listing_page_link.label = await translationRequest({
            body: costPage.question_listing_page_link.label,
            code,
          });
        }
        if (costPage.top_cities_cost) {
          costPage.top_cities_cost = await Promise.all(
            costPage.top_cities_cost.map(async (cityCost) => {
              cityCost.name = await translationRequest({
                body: cityCost.name,
                code,
              });
              return cityCost;
            })
          );
        }
        if (costPage.keypoints) {
          costPage.keypoints = await Promise.all(
            costPage.keypoints.map(async (key) => {
              if (key?.label) {
                key.label = await translationRequest({
                  body: key.label,
                  code,
                });
              }
              if (key?.value) {
                key.value = await translationRequest({
                  body: key.value,
                  code,
                });
              }
              return key;
            })
          );
        }
        let topContent: any[] = [];
        let mainContent: any[] = [];
        let bottomContent: any[] = [];
        let start = 0;
        let end = 10;
        let part;
        if (costPage.top_content) {
          const topContentParts = costPage.top_content
            .split(/(<[^>]+>)/)
            .filter((part) => part !== "");
          while (true) {
            part = topContentParts.slice(start, end);
            if (part.length === 0) {
              break;
            }
            part = await translationRequest({ body: part, code });
            topContent.push(part);
            start += 10;
            end += 10;
          }
          costPage.top_content = topContent.join("");
        }
        if (costPage.bottom_content) {
          const bottomContentParts = costPage.bottom_content
            .split(/(<[^>]+>)/)
            .filter((part) => part !== "");
          while (true) {
            part = bottomContentParts.slice(start, end);
            if (part.length === 0) {
              break;
            }
            part = await translationRequest({ body: part, code });
            bottomContent.push(part);
            start += 10;
            end += 10;
          }
          costPage.bottom_content = bottomContent.join("");
        }
        if (costPage.main_content) {
          const mainContentParts = costPage.main_content
            .split(/(<[^>]+>)/)
            .filter((part) => part !== "");
          while (true) {
            part = mainContentParts.slice(start, end);
            if (part.length === 0) {
              break;
            }
            part = await translationRequest({ body: part, code });
            mainContent.push(part);
            start += 10;
            end += 10;
          }
          costPage.main_content = mainContent.join("");
        }
        if (costPage.cost_blocks) {
          costPage.cost_blocks = await Promise.all(
            costPage.cost_blocks.map(async (costBlock) => {
              costBlock.title = await translationRequest({
                body: costBlock.title,
                code,
              });
              return costBlock;
            })
          );
        }
        if (costPage.side_links?.label) {
          costPage.side_links.label = await translationRequest({
            body: costPage.side_links.label,
            code,
          });
        }
        if (costPage.doctors_section.title) {
          costPage.doctors_section.title = await translationRequest({
            body: costPage.doctors_section.title,
            code,
          });
        }
        if (costPage.doctors_section.doctors) {
          costPage.doctors_section.doctors = await Promise.all(
            costPage.doctors_section.doctors.map(async (doctor) => {
              doctor.full_name = `${docKeyword[code]} ${(
                await translationRequest({
                  body: doctor.full_name
                    .replace("Dr. ", "")
                    .replace(/\./g, "")
                    .replace(/ /g, "-"),
                  code: code,
                })
              ).replace(/-/g, " ")}`;
              if (doctor.bio) {
                doctor.bio = await translationRequest({
                  body: doctor.bio,
                  code,
                });
              }
              if (doctor.experience) {
                doctor.experience = await translationRequest({
                  body: doctor.experience,
                  code,
                });
              }
              return doctor;
            })
          );
        }
        if (costPage.facility_section.title) {
          costPage.facility_section.title = await translationRequest({
            body: costPage.facility_section.title,
            code,
          });
        }
        if (costPage.facility_section.facilities) {
          costPage.facility_section.facilities = await Promise.all(
            costPage.facility_section.facilities.map(async (facility) => {
              facility.name = await translationRequest({
                body: facility.name,
                code,
              });
              facility.location = await translationRequest({
                body: facility.location,
                code,
              });
              return facility;
            })
          );
        }
        if (costPage.faqs?.label) {
          costPage.faqs.label = await translationRequest({
            body: costPage.faqs.label,
            code,
          });
        }
        if (costPage.faqs?.data) {
          costPage.faqs.data = await Promise.all(
            costPage.faqs.data.map(async (faq) => {
              faq.question = await translationRequest({
                body: faq.question,
                code,
              });
              let part = faq.answer
                .split(/(<[^>]+>)/)
                .filter((part) => part !== "");
              faq.answer = await translationRequest({ body: part, code });
              return faq;
            })
          );
        }
        if (costPage.related_questions?.label) {
          costPage.related_questions.label = await translationRequest({
            body: costPage.related_questions.label,
            code,
          });
          costPage.related_questions.questions = await Promise.all(
            costPage.related_questions.questions.map(async (question) => {
              question.body = await translationRequest({
                body: question.body,
                code,
              });
              if (question.top_answer.body) {
                let part = question.top_answer.body
                  .split(/(<[^>]+>)/)
                  .filter((part) => part !== "");
                question.top_answer.body = await translationRequest({
                  body: part,
                  code,
                });
              }
              if (question.top_answer.author.author_type) {
                question.top_answer.author.author_type =
                  await translationRequest({
                    body: question.top_answer.author.author_type,
                    code,
                  });
              }
              if (question.top_answer.author.full_name) {
                question.top_answer.author.full_name = `${docKeyword[code]} ${(
                  await translationRequest({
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
        costPage.related_blogs = await Promise.all(
          costPage.related_blogs.map(async (blog) => {
            blog.title = await translationRequest({
              body: blog.title,
              code,
            });
            blog.description = await translationRequest({
              body: blog.description,
              code,
            });
            return blog;
          })
        );
        costPage.internal_linkings = await Promise.all(
          costPage.internal_linkings.map(async (links) => {
            if (links?.label) {
              links.label = await translationRequest({
                body: links.label,
                code,
              });
            }
            return links;
          })
        );
        await freeKnexConnection("cost_page_translation").insert({
          translatable_id: costPage.id,
          translatable_type: _.startCase(ENTITY.COST.toLowerCase()),
          translation: costPage,
          language_code: code,
          url: costPage.url,
          created_at: new Date(),
          updated_at: new Date(),
        });
        // console.log(`${code}:${costPage.id}`);
      }
    }
  } catch (error: any) {
    console.error("ERROR => ", error.message);
    if (retryCount < MAX_RETRIES) {
      setTimeout(() => {
        translateCostPage(costPageUrl, retryCount + 1);
      }, 10000);
    }
  }
}
