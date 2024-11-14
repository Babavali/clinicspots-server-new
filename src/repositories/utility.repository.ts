import _ from "lodash";
import { getQueryManager } from "../core/dataLayes/manager";
import { Actionables } from "../entity/actionables.entity";
import { handleDbException } from "../exceptions/handleDbExceptions.middleware";
import { container } from "../loaders/container";
import { ENTITY } from "../utils/enums/entity.enum";
import { String } from "aws-sdk/clients/batch";
import {
  Answer,
  Country,
  Page,
  Categorizable,
  Category,
  DoctorVisit,
  Facility,
  FacilityPhone,
  Media,
  Service,
  ServiceProvider,
  Slug,
  Specialization,
  SpecializationOwner,
  View,
  Doctor,
  DoctorPhone,
  City,
  Area,
} from "../entity";
import { startOfMonth, format } from "date-fns";
import axios from "axios";
import config from "../config";
import { FilteringObj } from "../utils/type";
import moment from "moment";
import { Rating } from "../utils/enums/rating.enum";
import { User } from "../entity/user.entity";
import { GetSpecEntity } from "../types/GetEntity.type";
import { ASSISTED_KEYS, REDIS_KEYS } from "../utils/enums/redisKeys.enum";
import { redisClient } from "../loaders/redis";
import { logCacheHit, logCacheMiss } from "../utils/logging.util";
import { sendRedisResponse } from "../utils/index.util";
import { EXPIRY } from "../utils/enums/redisExpiry.enum";
import { Appointment } from "../entity/appointment.entity";
import { PageDto, PageMetaDto, PageOptionsDto } from "../dtos";
import { REVIEW_ENTITY_TYPE } from "../utils/enums/facilityType.enum";
import { freegetQueryManager } from "../core/dataLayes/freemanager";
import { Organization } from "../entity/organisations.entity";
import { DoctorWidgetKeys } from "../entity/doctorWidgetKeys";
import { FacilityWidgetKeys } from "../entity/facilityWidgetKeys";

class UtilityRepository {
  protected cityRepo = container.cradle.cityRepository;
  async addClick(body: {
    entity_id: number;
    entity_type: string;
    city: string;
    url: string;
    button_type: string;
    city_id?: number;
  }) {
    try {
      const city = await this.cityRepo.getCityByName(body?.city);
      body.city_id = city?.id;
      return await getQueryManager()
        .createQueryBuilder()
        .insert()
        .into(Actionables)
        .values({
          entity_id: body?.entity_id,
          entity_type: _.startCase(body?.entity_type?.toLowerCase()),
          location_id: body?.city_id,
          location_type: _.startCase(ENTITY.CITY.toLowerCase()),
          url: body?.url,
          button_type: body?.button_type,
          created_at: new Date(),
          updated_at: new Date(),
        })
        .updateEntity(false)
        .execute();
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getLocationFromCoordinates(latitude: string, longitude: string) {
    try {
      const result = await axios
        .get(
          `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latitude},${longitude}&key=${config.google_geocoding_api}`
        )
        .then((res) => {
          return res.data;
        })
        .catch((err) => {
          console.log(err);
        });
      return result;
    } catch (err: any) {
      throw handleDbException(err);
    }
  }

  async incrementViewCount(
    entityId: number,
    entityType: String,
    type: string,
    url: string
  ) {
    try {
      const existingView = await getQueryManager()
        .createQueryBuilder(View, "view")
        .where("view.viewable_id = :entityId", { entityId })
        .andWhere("view.viewable_type = :entityType", { entityType })
        .andWhere("view.type = :type", { type })
        .andWhere("view.url = :url", { url })
        .andWhere("view.date = :date", {
          date: format(startOfMonth(new Date()), "yyyy-MM-dd HH:mm:ss"),
        })
        .getRawOne();
      if (!existingView) {
        await getQueryManager()
          .createQueryBuilder()
          .insert()
          .into(View)
          .values({
            viewable_id: entityId,
            viewable_type: _.startCase(entityType.toLowerCase()),
            count: 1,
            type: type,
            url: url,
            date: format(startOfMonth(new Date()), "yyyy-MM-dd HH:mm:ss"),
            created_at: new Date(),
            updated_at: new Date(),
          })
          .updateEntity(false)
          .execute();
      } else {
        await getQueryManager()
          .createQueryBuilder()
          .update(View)
          .set({
            count: existingView.view_count + 1,
          })
          .where("viewable_id = :entityId", { entityId })
          .andWhere("viewable_type = :entityType", { entityType })
          .andWhere("type = :type", { type })
          .andWhere("url = :url", { url })
          .andWhere("date = :date", {
            date: format(startOfMonth(new Date()), "yyyy-MM-dd HH:mm:ss"),
          })
          .execute();
      }
    } catch (err: any) {
      handleDbException(err);
    }
  }

  // async getCustomDoctorsFromURLs(urls: string[]) {
  //   try {
  //     const doctors = await getQueryManager()
  //       .createQueryBuilder(Page, "page")
  //       .select([
  //         "page.url AS url",
  //         "page.meta_data AS meta_data",
  //         "json_extract(page.meta_data, '$.ordered_doctors[*].id') AS ordered_doctors",
  //       ])
  //       .where("page.url IN (:...urls)", { urls })
  //       .getRawMany();
  //     doctors.forEach((obj) => this.utilityService.parseJSONFields(obj));
  //     return doctors;
  //   } catch (err: any) {
  //     handleDbException(err);
  //   }
  // }

  async getViewCount(
    entityId: number,
    entityType: string,
    type: string,
    filteringObj?: FilteringObj | null,
    url?: string | null,
    customUrls?: any
  ) {
    try {
      let viewQB = freegetQueryManager()
        .createQueryBuilder(View, "view")
        .select(["SUM(view.count) AS view_count"])
        .where("view.viewable_id = :entityId", { entityId })
        .andWhere("view.viewable_type = :entityType", {
          entityType: _.startCase(entityType.toLowerCase()),
        })
        .andWhere("view.type = :type", { type });

      let startDate;
      let endDate;
      if (filteringObj?.date) {
        startDate = moment(filteringObj.date)
          .startOf("month")
          // .subtract(1, "days")
          .format("YYYY-MM-DD HH:mm:ss");
        endDate = moment(filteringObj.date)
          .endOf("month")
          .format("YYYY-MM-DD HH:mm:ss");
        // } else {
        //   startDate = moment()
        //     .startOf("month")
        //     // .subtract(1, "days")
        //     .format("YYYY-MM-DD HH:mm:ss");
        //   endDate = moment().endOf("month").format("YYYY-MM-DD HH:mm:ss");

        viewQB = viewQB
          .andWhere(`view.date >= '${startDate}'`)
          .andWhere(`view.date <= '${endDate}'`);
      }

      if (url) {
        viewQB = viewQB.andWhere("view.url =:url", { url });
      }

      if (customUrls) {
        viewQB = viewQB.andWhere("view.url NOT IN (:customUrls)", {
          customUrls,
        });
      }

      const view = await viewQB.getRawOne();

      return view;
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getOrgFacilityViewCount(
    entityIds: any,
    entityType: string,
    type: string,
    filteringObj?: FilteringObj | null,
    url?: string | null,
    customUrls?: any
  ) {
    try {
      let viewQB = freegetQueryManager()
        .createQueryBuilder(View, "view")
        .select(["SUM(view.count) AS view_count"])
        .where("view.viewable_id IN (:entityIds)", { entityIds })
        .andWhere("view.viewable_type = :entityType", {
          entityType: _.startCase(entityType.toLowerCase()),
        })
        .andWhere("view.type = :type", { type });

      let startDate;
      let endDate;
      if (filteringObj?.date) {
        startDate = moment(filteringObj.date)
          .startOf("month")
          // .subtract(1, "days")
          .format("YYYY-MM-DD HH:mm:ss");
        endDate = moment(filteringObj.date)
          .endOf("month")
          .format("YYYY-MM-DD HH:mm:ss");
        // } else {
        //   startDate = moment()
        //     .startOf("month")
        //     // .subtract(1, "days")
        //     .format("YYYY-MM-DD HH:mm:ss");
        //   endDate = moment().endOf("month").format("YYYY-MM-DD HH:mm:ss");

        viewQB = viewQB
          .andWhere(`view.date >= '${startDate}'`)
          .andWhere(`view.date <= '${endDate}'`);
      }

      if (url) {
        viewQB = viewQB.andWhere("view.url =:url", { url });
      }

      if (customUrls) {
        viewQB = viewQB.andWhere("view.url NOT IN (:customUrls)", {
          customUrls,
        });
      }

      const view = await viewQB.getRawOne();

      return view;
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async voteAnswer(id: number, type: any) {
    try {
      const currentVote = await getQueryManager()
        .createQueryBuilder(Answer, "answer")
        .select([
          "answer.upvotes AS upvote_count",
          "answer.downvotes AS downvote_count",
        ])
        .where("answer.id = :id", { id }) // Corrected where clause
        .getRawOne();

      if (!currentVote) {
        throw new Error(`No answer found with id ${id}`);
      }

      const newUpvoteCount =
        type === Rating.UPVOTE
          ? currentVote.upvote_count + 1
          : type === Rating.REMOVEUPVOTE
          ? Math.max(currentVote.upvote_count - 1, 0)
          : currentVote.upvote_count;

      const newDownvoteCount =
        type === Rating.DOWNVOTE
          ? currentVote.downvote_count + 1
          : currentVote.downvote_count;

      await getQueryManager()
        .createQueryBuilder()
        .update(Answer)
        .set({
          upvotes: newUpvoteCount,
          downvotes: newDownvoteCount,
          updated_at: new Date(),
        })
        .where("id = :id", { id }) // Corrected where clause
        .execute();
      return newUpvoteCount;
    } catch (err: any) {
      throw handleDbException(err);
    }
  }

  async verifyUser(phone: string) {
    try {
      const user = await getQueryManager()
        .createQueryBuilder(User, "user")
        .select("user.phone_verified_at AS phone_verified_at")
        .where("phone LIKE :phone", { phone })
        .getRawOne();

      if (!user?.phone_verified_at)
        return await getQueryManager()
          .createQueryBuilder()
          .update(User)
          .set({
            phone_verified_at: new Date(),
          })
          .where("phone LIKE :phone", { phone })
          .execute();
    } catch (err: any) {
      throw handleDbException(err);
    }
  }

  async bookAppointment(body) {
    try {
      let userId;
      if (body?.phone || body?.email) {
        let user = await getQueryManager().find(User, {
          where: [{ phone: body?.phone }, { email: body?.email }],
        });

        userId = user[0]?.id;
        if (!user || user.length === 0) {
          const newUser = await getQueryManager()
            .createQueryBuilder()
            .insert()
            .into(User)
            .values({
              first_name: body?.name?.split(" ")[0] || null,
              last_name: body?.name?.split(" ")[1] || null,
              email: body?.email,
              country_id: body?.country_id,
              phone: body?.phone,
              created_at: new Date(),
              updated_at: new Date(),
            })
            .updateEntity(false)
            .execute();

          userId = newUser?.raw?.insertId;
        }

        const appointment = await getQueryManager()
          .createQueryBuilder()
          .insert()
          .into(Appointment)
          .values({
            user_id: userId,
            entity_id: body?.entity_id,
            entity_type: body?.entity_type,
            meta_data: body?.meta_data,
          })
          .execute();

        return appointment?.raw?.affectedRows === 1;
      }
    } catch (err: any) {
      throw handleDbException(err);
    }
  }

  async getMediaByEntity(
    entityId: number,
    entityType: string,
    purpose?: string
  ) {
    try {
      const mediaQB = getQueryManager()
        .createQueryBuilder(Media, "media")
        .select("media.name AS media")
        .where(
          "media.entity_id = :entityId AND media.entity_type = :entityType",
          {
            entityId,
            entityType,
          }
        );
      if (purpose) {
        mediaQB.andWhere("media.purpose = :purpose", { purpose });
      }
      return await mediaQB.getRawOne();
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getAllPagesUrls() {
    try {
      const result = getQueryManager()
        .createQueryBuilder(Page, "page")
        .select("page.url AS url")
        .where("page.is_active = 1");
      return await result.getRawMany();
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getSlugByEntity(entityId: number, entityType: string) {
    try {
      return await getQueryManager()
        .createQueryBuilder(Slug, "slug")
        .select("slug.slug AS slug")
        .where(
          "slug.sluggable_id = :entityId AND slug.sluggable_type = :entityType",
          {
            entityId,
            entityType,
          }
        )
        .getRawOne();
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getDoctorIdBySlug(docSlug: string) {
    try {
      return await getQueryManager()
        .createQueryBuilder(Slug, "slug")
        .select("slug.sluggable_id AS id")
        .where("slug.slug = :docSlug", { docSlug })
        .getRawOne();
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getDoctorSpecializations(
    doctorId: number | undefined
  ): Promise<GetSpecEntity[]> {
    try {
      let result: GetSpecEntity[] = [];

      if (doctorId) {
        const redisKey = `${REDIS_KEYS.DOCTOR_SPECIALIZATIONS}:${ASSISTED_KEYS.DOCTOR_ID}#${doctorId}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.DOCTOR, this.getDoctorSpecializations.name);

          return sendRedisResponse(cacheResults);
        } else {
          logCacheMiss(ENTITY.DOCTOR, this.getDoctorSpecializations.name);

          let specializations: GetSpecEntity[] = await getQueryManager()
            .createQueryBuilder(SpecializationOwner, "specOwner")
            .select("spec.name AS name")
            .leftJoin(
              Specialization,
              "spec",
              "spec.id = specOwner.specialization_id"
            )
            .where(
              "specOwner.specialization_owners_id = :doctorId AND specOwner.specialization_owners_type = 'Doctor'",
              { doctorId }
            )
            .getRawMany();

          if (specializations.length > 0) result = specializations;

          await redisClient.set(redisKey, JSON.stringify(result), {
            EX: EXPIRY.SEVEN_DAYS,
          });
        }
      }

      return result;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async getFacilityAddress(facilityId: number) {
    try {
      return await getQueryManager()
        .createQueryBuilder(Facility, "facility")
        .select([
          "facility.name AS name",
          "facility.address_line AS address_line",
          "facility.additional_address_line AS additional_address_line",
          "facility.landmark AS landmark",
        ])
        .where("facility.id = :facilityId", { facilityId })
        .getRawOne();
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getDoctorVisits(doctorId: number, facilityId: number) {
    try {
      const res = await getQueryManager()
        .createQueryBuilder(DoctorVisit, "doc_visits")
        .select("doc_visits.visiting_hours AS visiting_hours")
        .where(
          "doc_visits.facility_id = :facilityId AND doc_visits.doctor_id = :doctorId",
          { facilityId, doctorId }
        )
        .getRawOne();
      this.parseJSONFields(res);
      return res;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  parseJSONFields(obj) {
    for (const key in obj) {
      if (typeof obj[key] === "string") {
        try {
          obj[key] = JSON.parse(obj[key]);
        } catch (error) {
          // Do nothing if parsing fails
        }
      }
    }
  }

  async getDoctorFacilities(doctorId: string) {
    try {
      const facilities = await getQueryManager()
        .createQueryBuilder(DoctorVisit, "docVisit")
        .select([
          "facility.name AS name",
          "facility.id AS id",
          "facility.address_line AS address_line",
          "facility.additional_address_line AS additional_address_line",
          "facility.landmark AS landmark",
          "JSON_OBJECT('name', `media`.`name`, 'purpose', `media`.`purpose`) AS media",
          "docVisit.fee AS fee",
          "country.code AS country_code",
        ])
        .innerJoin(Facility, "facility", "facility.id = docVisit.facility_id")
        .leftJoin(
          "facility.media",
          "media",
          "media.entity_id = facility.id AND media.entity_type = 'Facility' AND media.purpose = 'logo'"
        )
        .leftJoin(Country, "country", "facility.country_id = country.id")
        .where("docVisit.doctor_id = :doctorId", { doctorId })
        .getRawMany();

      facilities.map((facility) => this.parseJSONFields(facility));
      return facilities;
    } catch (error: any) {
      throw handleDbException(error);
    }
  }

  async reviewChangeChatgpt(body: any) {
    try {
      const customPrompts = `Paraphrase the review "${body.body}". Keep the language simple. Do not miss out to praraphrase any information mentioned in the text provided. The word count of the output must be similar to the word count of the input provided.Please provide the response without including escape characters like backslashes ("\") or newlines ("\n").`;
      const response = await axios.post(
        "https://api.openai.com/v1/chat/completions",
        {
          model: "gpt-3.5-turbo",
          messages: [
            { role: "system", content: "You are a helpful assistant." },
            { role: "user", content: customPrompts },
          ],
        },
        {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${process.env.CHATGPT_API_KEY}`,
          },
        }
      );
      return response.data.choices[0].message.content;
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getDoctorListedUrls(doctorId: number) {
    try {
      const stringifiedDoctorId = JSON.stringify(doctorId);
      // Now use the doctorId in the SQL query for pages
      const res = await getQueryManager()
        .createQueryBuilder(Page, "pages")
        .select("JSON_ARRAYAGG(pages.url) as url")
        .where(
          "JSON_CONTAINS(json_extract(meta_data, '$.ordered_doctors[*].id'), :doctorId)",
          { doctorId: stringifiedDoctorId }
        )
        .getRawOne();
      this.parseJSONFields(res);
      return res;
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getDoctorByUUIDKey(doctorKey: string) {
    try {
      if (doctorKey) {
        const redisKey = `${REDIS_KEYS.DOCTOR_WIDGET_KEY}:${ASSISTED_KEYS.KEY}#${doctorKey}`;
        const cacheResults = await redisClient.get(redisKey);

        if (cacheResults) {
          logCacheHit(ENTITY.AREA, this.getDoctorByUUIDKey.name);

          return JSON.parse(cacheResults);
        } else {
          logCacheMiss(ENTITY.AREA, this.getDoctorByUUIDKey.name);
          const result = await getQueryManager()
            .createQueryBuilder(DoctorWidgetKeys, "doctorWidgetKeys")
            .select([
              "doctorWidgetKeys.doctor_id AS doctor_id",
              "doctor",
              "city",
              "JSON_ARRAYAGG(JSON_OBJECT('id', facility.id, 'name', facility.name, 'city', facility_city.name, 'area', facility_area.name)) AS facilities",
              "facility_city",
              "facility_area",
              "media.name AS media",
              "slug.slug AS slug",
              "city_slug.slug AS city_slug",
            ])
            .innerJoin(
              Doctor,
              "doctor",
              "doctor.id = doctorWidgetKeys.doctor_id"
            )
            .leftJoin(
              "doctor.media",
              "media",
              "media.entity_type = 'Doctor' AND media.purpose = 'display_picture'"
            )
            .leftJoin(City, "city", "city.id = doctor.city_id")
            .leftJoin(
              Slug,
              "city_slug",
              "city_slug.sluggable_id = city.id AND city_slug.sluggable_type = 'City'"
            )
            .innerJoin(
              Slug,
              "slug",
              "slug.sluggable_id = doctor.id AND slug.sluggable_type = 'Doctor'"
            )
            .leftJoin(DoctorVisit, "docVisit", "docVisit.doctor_id = doctor.id")
            .leftJoin(
              Facility,
              "facility",
              "docVisit.facility_id = facility.id"
            )
            .leftJoin(
              "facility.slug",
              "facilitySlug",
              "facilitySlug.sluggable_type = 'Facility'"
            )
            .leftJoin(
              City,
              "facility_city",
              "facility_city.id = facility.city_id"
            )
            .leftJoin(
              Area,
              "facility_area",
              "facility_area.id = facility.area_id"
            )
            .where("doctorWidgetKeys.key = :doctorKey", { doctorKey })
            .getRawOne();
          this.parseJSONFields(result);
          if (result)
            await redisClient.set(redisKey, JSON.stringify(result), {
              EX: EXPIRY.TWO_DAYS,
            });

          return result;
        }
      }
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getBookAppointmentPage(
    filteringObj: FilteringObj,
    pageOptionsDto: PageOptionsDto
  ) {
    let doctors = await getQueryManager()
      .createQueryBuilder(Doctor, "doctor")
      .select([
        "doctor.id AS id",
        "doctor.title_name AS title_name",
        "doctor.first_name AS first_name",
        "doctor.middle_name AS middle_name",
        "doctor.last_name AS last_name",
        "doctor.gender AS gender",
        "doctor.email AS email",
        "doctor.phone AS docPhone",
        "doctor.whatsapp_number AS whatsapp_number",
        "docPhone.phone AS phone",
        "doctor.website AS website",
        // "doctor.bio AS bio",
        // "doctor.autogenerated_bio AS autogenerated_bio",
        "doctor.promotion AS promotion",
        "doctor.city_id AS city_id",
        "city.name AS city_name",
        "doctor.start_year AS start_year",
        "media.name AS media",
        "docSlug.slug AS doctorSlug",
        "doctor.verified_at AS verified_at",
        //"JSON_ARRAYAGG(JSON_OBJECT('council_name', docRegistration.council_name, 'year_registered', docRegistration.year_registered, 'registration_number', docRegistration.registration_number))as registrations",
        "JSON_ARRAYAGG(JSON_OBJECT('id', facility.id, 'status_id', facility.status_id, 'name', facility.name, 'type', facility.type, 'slug', facilitySlug.slug, 'area_id', facility.area_id, 'city_id', facility.city_id, 'latitude', facility.latitude, 'longitude', facility.longitude, 'fee', docVisit.fee, 'on_call', docVisit.on_call, 'visiting_hours', docVisit.visiting_hours, 'city_name', city.name, 'calling_number', fphone.phone, 'google_map_link',facility.google_map_link)) AS facilities",
        //"JSON_ARRAYAGG(JSON_OBJECT('role', doctorExperience.role, 'organization', doctorExperience.organisation, 'started_at', doctorExperience.started_at, 'ended_at', doctorExperience.ended_at)) AS experience",
        "JSON_ARRAYAGG(docEducation.course) AS educationsArr",
        //"JSON_ARRAYAGG(JSON_OBJECT('field_of_study',docEducation.field_of_study,'course',docEducation.course,'college',docEducation.college,'graduation_year',docEducation.graduation_year)) AS educations",
      ])
      .leftJoin(DoctorPhone, "docPhone", "doctor.id = docPhone.doctor_id")
      .leftJoin(
        Media,
        "media",
        "media.entity_id = doctor.id AND media.entity_type = :type",
        { type: REVIEW_ENTITY_TYPE.DOCTOR }
      )
      .innerJoin("doctor.slug", "docSlug", "docSlug.sluggable_type = 'Doctor'")
      .leftJoin(DoctorVisit, "docVisit", "docVisit.doctor_id = doctor.id")
      // *left join and not inner join as sometimes doctors are promoted even if they don't have facility
      .leftJoin(Facility, "facility", "docVisit.facility_id = facility.id")
      .leftJoin(FacilityPhone, "fphone", "fphone.facility_id = facility.id")
      .leftJoin(
        "facility.slug",
        "facilitySlug",
        "facilitySlug.sluggable_type = 'Facility'"
      )
      .leftJoin(City, "city", "city.id = facility.city_id")
      .leftJoin("doctor.doctor_education", "docEducation")
      //.leftJoin("doctor.doctor_experience", "doctorExperience")
      //.leftJoin("doctor.doctor_registration", "docRegistration")
      .where("doctor.status_id = 1")
      .andWhere("doctor.book_appointment_status = 1");

    if (filteringObj.city_id) {
      doctors.andWhere(
        "doctor.city_id = :cityId AND facility.city_id = :cityId",
        { cityId: filteringObj.city_id }
      );
    }

    if (filteringObj.area_id) {
      doctors.andWhere("facility.area_id = :areaId", {
        areaId: filteringObj.area_id,
      });
    }

    if (filteringObj.specialization_id) {
      doctors
        .leftJoin(
          SpecializationOwner,
          "specOwner",
          "specOwner.specialization_owners_id = doctor.id AND specOwner.specialization_owners_type = 'Doctor'"
        )
        .leftJoin(
          Specialization,
          "spec",
          "spec.id = specOwner.specialization_id"
        )
        .andWhere("spec.id = :specializationId", {
          specializationId: filteringObj.specialization_id,
        });
    }

    const doctorsArr = await doctors
      .groupBy("doctor.id")
      .offset(pageOptionsDto?.skip)
      .limit(pageOptionsDto?.perPage)
      .execute();

    doctorsArr.forEach((obj) => this.parseJSONFields(obj));

    const total = await doctors.getCount();
    const pageMetaDto = new PageMetaDto({ total, pageOptionsDto });
    const result = new PageDto(doctorsArr, pageMetaDto);

    return result;
  }
  catch(err: any) {
    handleDbException(err);
  }

  async getAllCategoriesServices() {
    try {
      // const redisKey = `${REDIS_KEYS.CATEGORY}`;
      // const cacheResults = await redisClient.get(redisKey);

      // if (cacheResults) {
      //   logCacheHit(ENTITY.CATEGORY, this.getAllCategories.name);

      //   return sendRedisResponse(cacheResults);
      // } else {
      //   logCacheMiss(ENTITY.CATEGORY, this.getAllCategories.name);
      const categories = await getQueryManager()
        .createQueryBuilder(Category, "category")
        .select([
          "category.id AS id",
          "category.name AS name",
          "JSON_ARRAYAGG(JSON_OBJECT('id',service.id,'name',service.name,'slug',service_slug.slug)) AS services",
        ])
        .leftJoin(
          Categorizable,
          "service_categorizable",
          "service_categorizable.category_id = category.id AND service_categorizable.categorizable_type = 'Service'"
        )
        .innerJoin(
          Service,
          "service",
          "service.id = service_categorizable.categorizable_id AND service.has_city_page = 1"
        )
        .innerJoin(
          Slug,
          "service_slug",
          "service_slug.sluggable_id = service.id AND service_slug.sluggable_type ='Service'"
        )
        .groupBy("category.id")
        .orderBy("category.name", "ASC")
        .getRawMany();

      categories.map((category) => this.parseJSONFields(category));

      //await redisClient.set(redisKey, JSON.stringify(categories));

      return categories;
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getAllCategoriesSpecializations() {
    try {
      const categories = await getQueryManager()
        .createQueryBuilder(Category, "category")
        .select([
          "category.id AS id",
          "category.name AS name",
          "JSON_ARRAYAGG(JSON_OBJECT('id',specialization.id,'name',specialization.name,'slug',spec_slug.slug)) AS specializations",
        ])
        .leftJoin(
          Categorizable,
          "spec_categorizable",
          "spec_categorizable.category_id = category.id AND spec_categorizable.categorizable_type = 'Specialization'"
        )
        .innerJoin(
          Specialization,
          "specialization",
          "specialization.id = spec_categorizable.categorizable_id AND specialization.has_city_page = 1"
        )
        .innerJoin(
          Slug,
          "spec_slug",
          "spec_slug.sluggable_id = specialization.id AND spec_slug.sluggable_type ='Specialization'"
        )
        .groupBy("category.id")
        .orderBy("category.name", "ASC")
        .getRawMany();

      categories.map((category) => this.parseJSONFields(category));

      return categories;
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getDoctorsCountByServiceId(serviceId) {
    try {
      // const redisKey = `${REDIS_KEYS.SERVICES_HAVING_DOCTORS}`;
      // const cacheResults = await redisClient.get(redisKey);

      // if (cacheResults) {
      //   logCacheHit(ENTITY.SERVICE, this.getDoctorsCountByServiceId.name);

      //   return sendRedisResponse(cacheResults);
      // } else {
      //logCacheMiss(ENTITY.SERVICE, this.getDoctorsCountByServiceId.name);
      const result = await getQueryManager()
        .createQueryBuilder(ServiceProvider, "serviceProvider")
        .select("COUNT(id) AS count")
        .where(
          "serviceProvider.service_id = :serviceId AND serviceProvider.service_providers_type = 'Doctor'",
          { serviceId }
        )
        .groupBy("serviceProvider.service_id")
        .getRawOne();

      //await redisClient.set(redisKey, JSON.stringify(result));

      return result;
      //}
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getDoctorsCountBySpecializationId(specId) {
    try {
      // const redisKey = `${REDIS_KEYS.SPECIALIZATIONS_HAVING_DOCTORS}`;
      // const cacheResults = await redisClient.get(redisKey);

      // if (cacheResults) {
      //   logCacheHit(
      //     ENTITY.SPECIALIZATION,
      //     this.getDoctorsCountBySpecializationId.name
      //   );

      //   return sendRedisResponse(cacheResults);
      // } else {
      //   logCacheMiss(
      //     ENTITY.SPECIALIZATION,
      //     this.getDoctorsCountBySpecializationId.name
      //   );
      const result = await getQueryManager()
        .createQueryBuilder(SpecializationOwner, "specializationOwner")
        .select("COUNT(id) AS count")
        .where(
          "specializationOwner.specialization_id = :specId AND specializationOwner.specialization_owners_type = 'Doctor'",
          { specId }
        )
        .groupBy("specializationOwner.specialization_id")
        .getRawOne();

      //await redisClient.set(redisKey, JSON.stringify(result));

      return result;
      //}
    } catch (err: any) {
      handleDbException(err);
    }
  }

  async getBookAppointmentPage(
    filteringObj: FilteringObj,
    pageOptionsDto: PageOptionsDto
  ) {
    let doctors = await getQueryManager()
      .createQueryBuilder(Doctor, "doctor")
      .select([
        "doctor.id AS id",
        "doctor.title_name AS title_name",
        "doctor.first_name AS first_name",
        "doctor.middle_name AS middle_name",
        "doctor.last_name AS last_name",
        "doctor.gender AS gender",
        "doctor.email AS email",
        "doctor.phone AS docPhone",
        "doctor.whatsapp_number AS whatsapp_number",
        "docPhone.phone AS phone",
        "doctor.website AS website",
        // "doctor.bio AS bio",
        // "doctor.autogenerated_bio AS autogenerated_bio",
        "doctor.promotion AS promotion",
        "doctor.city_id AS city_id",
        "city.name AS city_name",
        "doctor.start_year AS start_year",
        "media.name AS media",
        "docSlug.slug AS doctorSlug",
        "doctor.verified_at AS verified_at",
        //"JSON_ARRAYAGG(JSON_OBJECT('council_name', docRegistration.council_name, 'year_registered', docRegistration.year_registered, 'registration_number', docRegistration.registration_number))as registrations",
        "JSON_ARRAYAGG(JSON_OBJECT('id', facility.id, 'status_id', facility.status_id, 'name', facility.name, 'type', facility.type, 'slug', facilitySlug.slug, 'area_id', facility.area_id, 'city_id', facility.city_id, 'latitude', facility.latitude, 'longitude', facility.longitude, 'fee', docVisit.fee, 'on_call', docVisit.on_call, 'visiting_hours', docVisit.visiting_hours, 'city_name', city.name, 'calling_number', fphone.phone, 'google_map_link',facility.google_map_link)) AS facilities",
        //"JSON_ARRAYAGG(JSON_OBJECT('role', doctorExperience.role, 'organization', doctorExperience.organisation, 'started_at', doctorExperience.started_at, 'ended_at', doctorExperience.ended_at)) AS experience",
        "JSON_ARRAYAGG(docEducation.course) AS educationsArr",
        //"JSON_ARRAYAGG(JSON_OBJECT('field_of_study',docEducation.field_of_study,'course',docEducation.course,'college',docEducation.college,'graduation_year',docEducation.graduation_year)) AS educations",
      ])
      .leftJoin(DoctorPhone, "docPhone", "doctor.id = docPhone.doctor_id")
      .leftJoin(
        Media,
        "media",
        "media.entity_id = doctor.id AND media.entity_type = :type",
        { type: REVIEW_ENTITY_TYPE.DOCTOR }
      )
      .innerJoin("doctor.slug", "docSlug", "docSlug.sluggable_type = 'Doctor'")
      .leftJoin(DoctorVisit, "docVisit", "docVisit.doctor_id = doctor.id")
      // *left join and not inner join as sometimes doctors are promoted even if they don't have facility
      .leftJoin(Facility, "facility", "docVisit.facility_id = facility.id")
      .leftJoin(FacilityPhone, "fphone", "fphone.facility_id = facility.id")
      .leftJoin(
        "facility.slug",
        "facilitySlug",
        "facilitySlug.sluggable_type = 'Facility'"
      )
      .leftJoin(City, "city", "city.id = facility.city_id")
      .leftJoin("doctor.doctor_education", "docEducation")
      //.leftJoin("doctor.doctor_experience", "doctorExperience")
      //.leftJoin("doctor.doctor_registration", "docRegistration")
      .where("doctor.status_id = 1")
      .andWhere("doctor.book_appointment_status = 1");

    if (filteringObj.city_id) {
      doctors.andWhere(
        "doctor.city_id = :cityId AND facility.city_id = :cityId",
        { cityId: filteringObj.city_id }
      );
    }

    if (filteringObj.area_id) {
      doctors.andWhere("facility.area_id = :areaId", {
        areaId: filteringObj.area_id,
      });
    }

    if (filteringObj.specialization_id) {
      doctors
        .leftJoin(
          SpecializationOwner,
          "specOwner",
          "specOwner.specialization_owners_id = doctor.id AND specOwner.specialization_owners_type = 'Doctor'"
        )
        .leftJoin(
          Specialization,
          "spec",
          "spec.id = specOwner.specialization_id"
        )
        .andWhere("spec.id = :specializationId", {
          specializationId: filteringObj.specialization_id,
        });
    }

    const doctorsArr = await doctors
      .groupBy("doctor.id")
      .offset(pageOptionsDto?.skip)
      .limit(pageOptionsDto?.perPage)
      .execute();

    doctorsArr.forEach((obj) => this.parseJSONFields(obj));

    const total = await doctors.getCount();
    const pageMetaDto = new PageMetaDto({ total, pageOptionsDto });
    const result = new PageDto(doctorsArr, pageMetaDto);

    return result;
  }

  async getOrganizationIdByUUIDKey(orgKey: string) {
    try {
      return await getQueryManager()
        .createQueryBuilder(Organization, "org")
        .select(["id AS id", "name AS name", "about AS about"])
        .where("widget_key = :key", { key: orgKey })
        .getRawOne();
    } catch (err: any) {
      throw handleDbException(err);
    }
  }

  async getDoctorUUIDKeyById(doctorId: number) {
    try {
      return await getQueryManager()
        .createQueryBuilder(DoctorWidgetKeys, "doctorWidgetKey")
        .select("doctorWidgetKey.key AS widgetKey")
        .where("doctor_id = :doctorId", { doctorId })
        .getRawOne();
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getFacilityUUIDKeyById(facilityId: number) {
    try {
      return await getQueryManager()
        .createQueryBuilder(FacilityWidgetKeys, "facilityWidgetKey")
        .select("facilityWidgetKey.key AS widgetKey")
        .where("facility_id = :facilityId", { facilityId })
        .getRawOne();
    } catch (error: any) {
      handleDbException(error);
    }
  }

  async getOrganizationFacilities(organizationKey: string) {
    try {
      const result = await getQueryManager()
        .createQueryBuilder(Facility, "facility")
        .select([
          "facility.id AS id",
          "facility.name AS name",
          "area.name AS area",
          "city.name AS city",
        ])
        .innerJoin(
          Organization,
          "org",
          "facility.organisation_id = org.id AND org.widget_key = :key",
          { key: organizationKey }
        )
        .leftJoin(Area, "area", "area.id = facility.area_id")
        .leftJoin(City, "city", "city.id = facility.city_id")
        .getRawMany();

      result.forEach((res) => this.parseJSONFields(res));
      return result;
    } catch (err: any) {
      throw handleDbException(err);
    }
  }

  async getDoctorVisitsByFacilityId(facilityId: number) {
    try {
      return await getQueryManager()
        .createQueryBuilder(DoctorVisit, "docVisit")
        .select([
          "doctor.id AS id",
          "doctor.title_name AS title_name",
          "doctor.first_name AS first_name",
          "doctor.middle_name AS middle_name",
          "doctor.last_name AS last_name",
        ])
        .innerJoin(Doctor, "doctor", "doctor.id = docVisit.doctor_id")
        .where("docVisit.facility_id = :facilityId", { facilityId })
        .getRawMany();
    } catch (err: any) {
      throw handleDbException(err);
    }
  }
}

export default UtilityRepository;
