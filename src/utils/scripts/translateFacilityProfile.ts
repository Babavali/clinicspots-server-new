const Connection = require("./connection");
import _ from "lodash";
import { ENTITY } from "../enums/entity.enum";
import axios from "axios";
const translationRequest = require("./translationReq");

export async function translateFacilityProfile(
  facilityProfileData,
  retryCount = 0
) {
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
    console.log("Requesting Profile:", facilityProfileData.slug);
    let facilityProfileResponse = (
      await axios.get(
        `https://newapi.clinicspots.com/api/site/${facilityProfileData.type.toLowerCase()}/${
          facilityProfileData.slug
        }`,
        {
          headers: {
            "X-PUBLIC-URL": `https://www.clinicspots.com/${facilityProfileData.type.toLowerCase()}/${
              facilityProfileData.slug
            }`,
          },
        }
      )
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
      const facility = _.cloneDeep(facilityProfileResponse);
      const translation = await Connection.select("*")
        .from("translation1")
        .where("translation1.translatable_id", "=", facility.facility.id)
        .andWhere("translation1.translatable_type", "=", "Facility")
        .andWhere("translation1.language_code", "=", code);

      if (translation.length === 0) {
        facility.facility.name = await translationRequest({
          body: facility.facility.name,
          code,
        });
        if (facility.facility.about && facility.facility.about !== "") {
          let parts = facility.facility.about
            .split(/(<[^>]+>)/)
            .filter((part) => part !== "");
          let part;
          let start = 0;
          let end = 10;
          let aboutBody: any[] = [];
          while (true) {
            part = parts.slice(start, end);
            if (part.length === 0) {
              break;
            }
            part = await translationRequest({ body: part, code });
            aboutBody.push(part);
            start += 10;
            end += 10;
          }
          facility.facility.about = aboutBody.join("");
        }
        if (
          facility.facility.surrounding &&
          facility.facility.surrounding !== ""
        ) {
          let parts = facility.facility.surrounding
            .split(/(<[^>]+>)/)
            .filter((part) => part !== "");
          let part;
          let start = 0;
          let end = 10;
          let surroundingBody: any[] = [];
          while (true) {
            part = parts.slice(start, end);
            if (part.length === 0) {
              break;
            }
            part = await translationRequest({ body: part, code });
            surroundingBody.push(part);
            start += 10;
            end += 10;
          }
          facility.facility.surrounding = surroundingBody.join("");
        }
        if (
          facility.facility.main_content &&
          facility.facility.main_content !== ""
        ) {
          let mainContentParts = facility.facility.main_content
            .split(/(<[^>]+>)/)
            .filter((part) => part !== "");
          let part;
          let start = 0;
          let end = 10;
          let mainContentBody: any[] = [];
          while (true) {
            part = mainContentParts.slice(start, end);
            if (part.length === 0) {
              break;
            }
            part = await translationRequest({ body: part, code });
            mainContentBody.push(part);
            start += 10;
            end += 10;
          }
          facility.facility.main_content = mainContentBody.join("");
        }
        if (facility.facility.full_address) {
          facility.facility.full_address = await translationRequest({
            body: facility.facility.full_address,
            code,
          });
        }
        facility.facility.accreditations = await Promise.all(
          facility.facility.accreditations.map(async (data) => {
            data.name = await translationRequest({
              body: data.name,
              code,
            });
            return data;
          })
        );
        if (facility.facility.city) {
          facility.facility.city.name = await translationRequest({
            body: facility.facility.city.name,
            code,
          });
        }
        if (facility.facility.area) {
          facility.facility.area.name = await translationRequest({
            body: facility.facility.area.name,
            code,
          });
        }
        facility.facility.specializations = await Promise.all(
          facility.facility.specializations.map(async (spec) => {
            return await translationRequest({
              body: spec,
              code,
            });
          })
        );
        facility.facility.doctors = await Promise.all(
          facility.facility.doctors.map(async (doctor) => {
            if (doctor.specializations && doctor.specializations !== "") {
              doctor.specializations = await translationRequest({
                body: doctor.specializations,
                code,
              });
            }
            if (doctor.educations && doctor.educations !== "") {
              doctor.educations = await translationRequest({
                body: doctor.educations,
                code,
              });
            }
            if (doctor.availability?.message) {
              doctor.availability.message = await translationRequest({
                body: doctor.availability.message,
                code,
              });
            }
            doctor.full_name = `${docKeyword[code]} ${(
              await translationRequest({
                body: doctor.full_name
                  .replace("Dr. ", "")
                  .replace(/\./g, "")
                  .replace(/ /g, "-"),
                code: code,
              })
            ).replace(/-/g, " ")}`;
            return doctor;
          })
        );
        facility.facility.patient_stories = await Promise.all(
          facility.facility.patient_stories.map(async (patientStory) => {
            patientStory.title = await translationRequest({
              body: patientStory.title,
              code,
            });
            patientStory.description = await translationRequest({
              body: patientStory.description,
              code,
            });
            return patientStory;
          })
        );
        facility.facility.payment_methods = await Promise.all(
          facility.facility.payment_methods.map(async (payment) => {
            return await translationRequest({
              body: payment,
              code,
            });
          })
        );
        facility.title = await translationRequest({
          body: facility.title,
          code,
        });
        facility.description = await translationRequest({
          body: facility.description,
          code,
        });
        facility.internal_linkings = await Promise.all(
          facility.internal_linkings.map(async (links) => {
            links.label = await translationRequest({
              body: links.label,
              code,
            });
            return links;
          })
        );
        facility.faqs.label = await translationRequest({
          body: facility.faqs.label,
          code,
        });
        facility.faqs.data = await Promise.all(
          facility.faqs.data.map(async (faq) => {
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
        await Connection("translation2").insert({
          translatable_id: facility.facility.id,
          translatable_type: _.startCase(ENTITY.FACILITY.toLowerCase()),
          translation: facility,
          url: facilityProfileResponse.facility.url,
          language_code: code,
          created_at: new Date(),
          updated_at: new Date(),
        });
        console.log(`${code}:${facility.facility.id}`);
      }
    }
  } catch (error: any) {
    console.error("ERROR => ", error.message);
    if (retryCount < MAX_RETRIES) {
      setTimeout(() => {
        translateFacilityProfile(facilityProfileData, retryCount + 1);
      }, 10000);
    }
  }
}
