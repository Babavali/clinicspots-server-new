const axios = require("axios");
const freeKnexConnection = require("./freeKnexConnection");
import _ from "lodash";
import { ENTITY } from "../enums/entity.enum";
const translationRequest = require("./translationReq");
export async function translateFacilityListing(url, retryCount = 0) {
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
    let facilityListingPage;
    for (let j = 1; j <= 5; j++) {
      let singleFacilityListing = (
        await axios.get(
          `https://newapi.clinicspots.com/api/site${url}?page=${j}`,
          {
            headers: {
              "X-PUBLIC-URL": `https://www.clinicspots.com${url}`,
            },
          }
        )
      ).data.data;
      if (j == 1) {
        facilityListingPage = singleFacilityListing;
      } else {
        facilityListingPage.facilities = [
          ...facilityListingPage.facilities,
          ...singleFacilityListing.facilities,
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
      const facilityListing = _.cloneDeep(facilityListingPage);
      const translation = await freeKnexConnection
        .select("*")
        .from("facility_listing_translation")
        .andWhere(
          "facility_listing_translation.translatable_type",
          "=",
          "Facility Listing"
        )
        .andWhere("facility_listing_translation.language_code", "=", code)
        .andWhere("facility_listing_translation.url", "=", url);

      if (translation.length === 0) {
        facilityListing.facilities = await Promise.all(
          facilityListing.facilities.map(async (facility) => {
            facility.name = await translationRequest({
              body: facility.name,
              code,
            });
            if (facility.full_address_line) {
              facility.full_address_line = await translationRequest({
                body: facility.full_address_line,
                code,
              });
            }
            if (facility.text_info) {
              let textInfo = facility.text_info
                .split(/(<[^>]+>)/)
                .filter((part) => part !== "");
              let textInfoBody: any[] = [];
              let start = 0;
              let end = 10;
              let part;
              while (true) {
                part = textInfo.slice(start, end);
                if (part.length === 0) {
                  break;
                }
                part = await translationRequest({ body: part, code });
                textInfoBody.push(part);
                start += 10;
                end += 10;
              }
              facility.text_info = textInfoBody.join("");
            }
            if (facility.city.name) {
              facility.city.name = await translationRequest({
                body: facility.city.name,
                code,
              });
            }
            if (facility.area.name) {
              facility.area.name = await translationRequest({
                body: facility.area.name,
                code,
              });
            }
            if (facility.country.name) {
              facility.country.name = await translationRequest({
                body: facility.country.name,
                code,
              });
            }
            return facility;
          })
        );
        facilityListing.title = await translationRequest({
          body: facilityListing.title,
          code,
        });
        facilityListing.page_heading = await translationRequest({
          body: facilityListing.page_heading,
          code,
        });
        facilityListing.description = await translationRequest({
          body: facilityListing.description,
          code,
        });
        let topBody: any[] = [];
        let bottomBody: any[] = [];
        let start = 0;
        let end = 10;
        let part;
        if (facilityListing.top_content.content) {
          const topContentParts = facilityListing.top_content.content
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
          facilityListing.top_content.content = topBody.join("");
        }
        if (facilityListing.bottom_content.content) {
          const bottomContentParts = facilityListing.bottom_content.content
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
          facilityListing.bottom_content.content = bottomBody.join("");
        }
        if (facilityListing.content_sections.heading) {
          facilityListing.content_sections.heading = await translationRequest({
            body: facilityListing.content_sections.heading,
            code,
          });
        }
        facilityListing.custom_links.label = await translationRequest({
          body: facilityListing.custom_links.label,
          code,
        });
        facilityListing.related_cost_pages.label = await translationRequest({
          body: facilityListing.related_cost_pages.label,
          code,
        });
        facilityListing.internal_linkings = await Promise.all(
          facilityListing.internal_linkings.map(async (links) => {
            links.label = await translationRequest({
              body: links.label,
              code,
            });
            return links;
          })
        );
        if (facilityListing.related_questions) {
          facilityListing.related_questions.label = await translationRequest({
            body: facilityListing.related_questions.label,
            code,
          });
          facilityListing.related_questions.questions = await Promise.all(
            facilityListing.related_questions.questions.map(
              async (question) => {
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
                  question.top_answer.author.full_name = `${
                    docKeyword[code]
                  } ${(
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
              }
            )
          );
        }
        facilityListing.faqs.label = await translationRequest({
          body: facilityListing.faqs.label,
          code,
        });
        facilityListing.faqs.data = await Promise.all(
          facilityListing.faqs.data.map(async (faq) => {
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
        await freeKnexConnection("facility_listing_translation").insert({
          translatable_type: _.startCase(ENTITY.FACILITY_LISTING.toLowerCase()),
          translation: facilityListing,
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
        translateFacilityListing(url, retryCount + 1);
      }, 10000);
    }
  }
}
