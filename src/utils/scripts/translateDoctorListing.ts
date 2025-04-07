const axios = require("axios");
const freeKnexConnection = require("./freeKnexConnection");
import _ from "lodash";
import { ENTITY } from "../enums/entity.enum";
const translationRequest = require("./translationReq");
export async function translateDoctorListing(url: string, retryCount = 0) {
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
    // console.log("Requesting URL: ", url);
    let doctorListingPage;
    for (let j = 1; j <= 5; j++) {
      let singleDoctorListing = (
        await axios.get(
          `https://newapi.clinicspots.com/api/site/doctors${url}?page=${j}`,
          {
            headers: {
              "X-PUBLIC-URL": url.startsWith('http') ? url : `https://www.clinicspots.com${url}`,
            },
          }
        )
      ).data.data;
      if (j == 1) {
        doctorListingPage = singleDoctorListing;
      } else {
        doctorListingPage.doctors.data = [
          ...doctorListingPage.doctors.data,
          ...singleDoctorListing.doctors.data,
        ];
      }
    }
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
      let translation = await freeKnexConnection
        .select("*")
        .from("doctor_listing_translation")
        .where(
          "doctor_listing_translation.translatable_type",
          "=",
          "Doctor Listing"
        )
        .andWhere("doctor_listing_translation.language_code", "=", code)
        .andWhere("doctor_listing_translation.url", "=", url);
      if (translation.length === 0) {
        const doctorListing = _.cloneDeep(doctorListingPage);
        doctorListing.doctors.data = await Promise.all(
          doctorListing.doctors.data.map(async (doctor) => {
            // console.log(doctor.full_name);
            doctor.full_name = `${docKeyword[code]} ${(
              await translationRequest({
                body: doctor.full_name
                  .replace("Dr. ", "")
                  .replace(/\./g, "")
                  .replace(/ /g, "-"),
                code: code,
              })
            ).replace(/-/g, " ")}`;
            // console.log(doctor.full_name);
            if (doctor.text_info) {
              doctor.text_info = await translationRequest({
                body: doctor.text_info,
                code,
              });
            }
            if (doctor.city.name) {
              doctor.city.name = await translationRequest({
                body: doctor.city.name,
                code,
              });
            }
            if (doctor.bio) {
              doctor.bio = await translationRequest({
                body: doctor.bio,
                code,
              });
            }
            if (doctor.educations) {
              doctor.educations = await Promise.all(
                doctor.educations.map(async (edu) => {
                  return await translationRequest({ body: edu, code });
                })
              );
            }
            doctor.experience = await translationRequest({
              body: doctor.experience,
              code,
            });
            if (doctor.specializations) {
              doctor.specializations = await Promise.all(
                doctor.specializations.map(async (spec) => {
                  return await translationRequest({ body: spec, code });
                })
              );
            }
            if (doctor.facilities) {
              doctor.facilities = await Promise.all(
                doctor.facilities.map(async (facility) => {
                  facility.name = await translationRequest({
                    body: facility.name,
                    code,
                  });
                  facility.city.name = await translationRequest({
                    body: facility.city.name,
                    code,
                  });
                  if (facility.area.name) {
                    facility.area.name = await translationRequest({
                      body: facility.area.name,
                      code,
                    });
                  }
                  if (facility.availability) {
                    facility.availability.message = await translationRequest({
                      body: facility.availability.message,
                      code,
                    });
                  }
                  return facility;
                })
              );
            }
            return doctor;
          })
        );
        doctorListing.title = await translationRequest({
          body: doctorListing.title,
          code,
        });
        doctorListing.page_heading = await translationRequest({
          body: doctorListing.page_heading,
          code,
        });
        doctorListing.description = await translationRequest({
          body: doctorListing.description,
          code,
        });
        let topBody: any[] = [];
        let bottomBody: any[] = [];
        let start = 0;
        let end = 10;
        let part;
        if (doctorListing.top_content) {
          const topContentParts = doctorListing.top_content
            .split(/(<[^>]+>)/)
            .filter((part) => part !== "");
          while (true) {
            part = topContentParts.slice(start, end);
            if (part.length === 0) {
              break;
            }
            part = await translationRequest({ body: part, code });
            topBody.push(part);
            start += 10;
            end += 10;
          }
          doctorListing.top_content = topBody.join("");
        }
        if (doctorListing.bottom_content) {
          const bottomContentParts = doctorListing.bottom_content
            .split(/(<[^>]+>)/)
            .filter((part) => part !== "");
          while (true) {
            part = bottomContentParts.slice(start, end);
            if (part.length === 0) {
              break;
            }
            part = await translationRequest({ body: part, code });
            bottomBody.push(part);
            start += 10;
            end += 10;
          }
          doctorListing.bottom_content = bottomBody.join("");
        }
        doctorListing.content_sections.heading = await translationRequest({
          body: doctorListing.content_sections.heading,
          code,
        });
        doctorListing.custom_links.label = await translationRequest({
          body: doctorListing.custom_links.label,
          code,
        });
        doctorListing.entity.name = await translationRequest({
          body: doctorListing.entity.name,
          code,
        });
        doctorListing.related_cost_pages.label = await translationRequest({
          body: doctorListing.related_cost_pages.label,
          code,
        });
        doctorListing.internal_linkings = await Promise.all(
          doctorListing.internal_linkings.map(async (links) => {
            links.label = await translationRequest({
              body: links.label,
              code,
            });
            return links;
          })
        );
        doctorListing.related_questions.label = await translationRequest({
          body: doctorListing.related_questions.label,
          code,
        });
        doctorListing.related_questions.questions = await Promise.all(
          doctorListing.related_questions.questions.map(async (question) => {
            question.body = await translationRequest({
              body: question.body,
              code,
            });
            question.meta_text = await translationRequest({
              body: question.meta_text,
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
              question.top_answer.author.author_type = await translationRequest(
                {
                  body: question.top_answer.author.author_type,
                  code,
                }
              );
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
        doctorListing.related_faqs.label = await translationRequest({
          body: doctorListing.related_faqs.label,
          code,
        });
        doctorListing.related_faqs.data = await Promise.all(
          doctorListing.related_faqs.data.map(async (faq) => {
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
        await freeKnexConnection("doctor_listing_translation").insert({
          translatable_type: _.startCase(ENTITY.DOCTOR_LISTING.toLowerCase()),
          translation: doctorListing,
          language_code: code,
          url,
          created_at: new Date(),
          updated_at: new Date(),
        });
        // console.log(`${code}:${url}`);
      }
    }
  } catch (error: any) {
    console.error("ERROR => ", error.message);
    if (retryCount < MAX_RETRIES) {
      setTimeout(() => {
        translateDoctorListing(url, retryCount + 1);
      }, 10000);
    }
  }
}
