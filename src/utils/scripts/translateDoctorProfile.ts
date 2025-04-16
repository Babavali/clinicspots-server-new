const freeKnexConnection = require("./freeKnexConnection");
import _ from "lodash";
import { ENTITY } from "../enums/entity.enum";
import axios from "axios";
const translationRequest = require("./translationReq");

export async function translateDoctorProfile(url, retryCount = 0) {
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
    // console.log("Requesting Profile:", url);
    let doctorProfileResponse = (
      await axios.get(`https://newapi.clinicspots.com/api/site${url}`, {
        headers: {
          "X-PUBLIC-URL": `https://www.clinicspots.com${url}`,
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
      const doctor = _.cloneDeep(doctorProfileResponse);
      const translation = await freeKnexConnection
        .select("*")
        .from("doctor_profile_translation")
        .where(
          "doctor_profile_translation.translatable_id",
          "=",
          doctor.doctor.id
        )
        .andWhere("doctor_profile_translation.translatable_type", "=", "Doctor")
        .andWhere("doctor_profile_translation.language_code", "=", code);

      if (translation.length === 0) {
        doctor.doctor.full_name = `${docKeyword[code]} ${(
          await translationRequest({
            body: doctor.doctor.full_name
              .replace("Dr. ", "")
              .replace(/\./g, "")
              .replace(/ /g, "-"),
            code: code,
          })
        ).replace(/-/g, " ")}`;
        if (doctor.doctor.bio) {
          doctor.doctor.bio = await translationRequest({
            body: doctor.doctor.bio,
            code,
          });
        }
        if (doctor.doctor.info && doctor.doctor.info !== "") {
          doctor.doctor.info = await translationRequest({
            body: doctor.doctor.info,
            code,
          });
        }
        doctor.doctor.answers = await Promise.all(
          doctor.doctor.answers.map(async (data) => {
            let part = data.body
              .split(/(<[^>]+>)/)
              .filter((part) => part !== "");
            data.body = await translationRequest({
              body: part,
              code,
            });
            data.question.body = await translationRequest({
              body: data.question.body,
              code,
            });
            return data;
          })
        );
        doctor.doctor.memberships = await Promise.all(
          doctor.doctor.memberships.map(async (membership) => {
            return await translationRequest({
              body: membership,
              code,
            });
          })
        );
        doctor.doctor.awards = await Promise.all(
          doctor.doctor.awards.map(async (award) => {
            award.name = await translationRequest({
              body: award.name,
              code,
            });
            return award;
          })
        );
        doctor.doctor.registrations = await Promise.all(
          doctor.doctor.registrations.map(async (registration) => {
            registration.council_name = await translationRequest({
              body: registration.council_name,
              code,
            });
            return registration;
          })
        );
        doctor.doctor.citations = await Promise.all(
          doctor.doctor.citations.map(async (citation) => {
            citation.paper_name = await translationRequest({
              body: citation.paper_name,
              code,
            });
            return citation;
          })
        );
        if (doctor.doctor.city) {
          doctor.doctor.city.name = await translationRequest({
            body: doctor.doctor.city.name,
            code,
          });
        }
        doctor.doctor.educations = await Promise.all(
          doctor.doctor.educations.map(async (education) => {
            education.course = await translationRequest({
              body: education.course,
              code,
            });
            education.college = await translationRequest({
              body: education.college,
              code,
            });
            if (education.field_of_study !== "") {
              education.field_of_study = await translationRequest({
                body: education.field_of_study,
                code,
              });
            }
            return education;
          })
        );
        if (doctor.doctor.experience) {
          doctor.doctor.experience = await translationRequest({
            body: doctor.doctor.experience,
            code,
          });
        }
        doctor.doctor.experiences = await Promise.all(
          doctor.doctor.experiences.map(async (experience) => {
            experience.role = await translationRequest({
              body: experience.role,
              code,
            });
            experience.organization = await translationRequest({
              body: experience.organization,
              code,
            });
            return experience;
          })
        );
        doctor.doctor.specializations = await Promise.all(
          doctor.doctor.specializations.map(async (specialization) => {
            specialization.name = await translationRequest({
              body: specialization.name,
              code,
            });
            return specialization;
          })
        );
        doctor.doctor.services = await Promise.all(
          doctor.doctor.services.map(async (service) => {
            service.name = await translationRequest({
              body: service.name,
              code,
            });
            return service;
          })
        );
        doctor.doctor.blogs_reviewed = await Promise.all(
          doctor.doctor.blogs_reviewed.map(async (blog) => {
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
        if (doctor.doctor.reviews) {
          doctor.doctor.reviews = await Promise.all(
            doctor.doctor.reviews.map(async (review) => {
              review.full_name = await translationRequest({
                body: review.full_name,
                code,
              });
              review.review = await translationRequest({
                body: review.review,
                code,
              });
              review.service_name = await translationRequest({
                body: review.service_name,
                code,
              });
              return review;
            })
          );
        }
        doctor.facilities = await Promise.all(
          doctor.facilities.map(async (facility) => {
            facility.name = await translationRequest({
              body: facility.name,
              code,
            });
            facility.full_address = await translationRequest({
              body: facility.full_address,
              code,
            });
            facility.city.name = await translationRequest({
              body: facility.city.name,
              code,
            });
            facility.area.name = await translationRequest({
              body: facility.area.name,
              code,
            });
            facility.area.city.name = await translationRequest({
              body: facility.area.city.name,
              code,
            });
            if (facility.area?.meta_data) {
              facility.area.meta_data.nearby_localities = await Promise.all(
                facility.area.meta_data.nearby_localities.map(async (loc) => {
                  loc.name = await translationRequest({
                    body: loc.name,
                    code,
                  });
                  return loc;
                })
              );
            }
            if (facility.availability?.message) {
              facility.availability.message = await translationRequest({
                body: facility.availability.message,
                code,
              });
            }
            return facility;
          })
        );
        doctor.title = await translationRequest({
          body: doctor.title,
          code,
        });
        doctor.description = await translationRequest({
          body: doctor.description,
          code,
        });
        doctor.internal_linkings = await Promise.all(
          doctor.internal_linkings.map(async (links) => {
            links.label = await translationRequest({
              body: links.label,
              code,
            });
            return links;
          })
        );
        doctor.faqs.label = await translationRequest({
          body: doctor.faqs.label,
          code,
        });
        doctor.faqs.data = await Promise.all(
          doctor.faqs.data.map(async (faq) => {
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
        await freeKnexConnection("doctor_profile_translation").insert({
          translatable_id: doctor.doctor.id,
          translatable_type: _.startCase(ENTITY.DOCTOR.toLowerCase()),
          translation: doctor,
          url: doctorProfileResponse.doctor.url,
          language_code: code,
          created_at: new Date(),
          updated_at: new Date(),
        });
        // console.log(`${code}:${doctor.doctor.id}`);
      }
    }
  } catch (error: any) {
    console.error("ERROR => ", error.message);
    if (retryCount < MAX_RETRIES) {
      setTimeout(() => {
        translateDoctorProfile(url, retryCount + 1);
      }, 10000);
    }
  }
}
