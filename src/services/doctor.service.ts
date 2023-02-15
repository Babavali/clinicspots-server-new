import _ from "lodash";
import { container } from "../loaders/container";
import { getQueryManager } from "../core/dataLayes/manager";
import {
  Answer,
  DoctorVisit,
  Service,
  ServiceProvider,
  Specialization,
  SpecializationOwner,
} from "../entity";
import { getImageUrl } from "./image.service";
import cls from "../plugins/cls";
import config from "../config";
type Facility = {
  logo: {
    url: string;
    alt_text: string;
  };
  id: number;
  name: string;
  slug: string;
  url: string;
  full_address: string;
  calling_number: string;
  map_link: string;
  is_published: boolean;
  city: {
    name: string;
    slug: string;
  };
  area: {
    name: string;
    slug: string;
    city: {};
    nearby_localities: {
      id: number;
      name: string;
      slug: string;
      distance: number;
    }[];
  };
  fee: number;
  on_call: boolean;
  visiting_hours: {};
  availability: { message: string; time: [] };
};
class DoctorService {
  protected doctorRepo = container.cradle.doctorRepo;
  protected facilityRepo = container.cradle.facilityRepo;
  protected slugRepo = container.cradle.slugRepo;
  protected page: any;

  getAreaDoctorIds(areaId: number, specializationId: number, doctorId: number) {
    return this.doctorRepo.getAreaDoctorIds(areaId, specializationId, doctorId);
  }

  getListingPages(doctorId: number) {
    return this.doctorRepo.getListingPages(doctorId);
  }

  async getDoctorBySlug(doctorSlug: string) {
    this.page = await cls.get("page");
    const doctor = await this.doctorRepo.getDoctorBySlug(doctorSlug);
    doctor.memberships = [...new Set(doctor.memberships)];
    doctor.emails = [...new Set(doctor.emails)];
    doctor.phones = [...new Set(doctor.phones)];
    doctor.facilitySlug = [...new Set(doctor.facilitySlug)];

    doctor.awards = _.uniqBy(
      doctor?.awards,
      function (obj: { name: string; year: string }) {
        return obj.name;
      }
    ).map((award) => {
      return {
        name: award.name,
        year: award.year,
      };
    });

    doctor.registrations = _.uniqBy(
      doctor?.registrations,
      function (obj: {
        council_name: string;
        year_registered: string;
        registration_number: string;
      }) {
        return obj.registration_number;
      }
    ).map((registration) => {
      return {
        council_name: registration.council_name,
        year_registered: registration.year_registered,
        registration_number: registration.registration_number,
      };
    });

    doctor.citations = _.uniqBy(
      doctor?.citations,
      function (obj: {
        paper_name: string;
        paper_link: string;
        published_year: string;
      }) {
        return obj.paper_name;
      }
    ).map((citation) => {
      return {
        paper_name: citation.paper_name,
        paper_link: citation.paper_link,
        published_year: citation.published_year,
      };
    });

    doctor.educations = _.uniqBy(
      doctor?.educations,
      function (obj: {
        field_of_study: string;
        course: string;
        college: string;
        greduation_year: string;
      }) {
        return obj.field_of_study;
      }
    ).map((education) => {
      return {
        field_of_study: education.field_of_study,
        course: education.course,
        college: education.college,
        greduation_year: education.greduation_year,
      };
    });

    doctor.experience = _.uniqBy(
      doctor?.experience,
      function (obj: {
        role: string;
        organization: string;
        started_at: string;
        ended_at: string;
      }) {
        return obj.organization;
      }
    ).map((experience) => {
      return {
        role: experience.role,
        organization: experience.organization,
        started_at: experience.started_at,
        ended_at: experience.ended_at,
      };
    });

    let result = {
      id: doctor?.id,
      full_name: doctor?.middle_name
        ? `${doctor?.title_name} ${doctor?.first_name} ${doctor?.middle_name} ${doctor?.last_name}`
        : `${doctor?.title_name} ${doctor?.first_name} ${doctor?.last_name}`,
      slug: doctorSlug,
      url: `/doctor/${doctorSlug}`,
      gender: doctor?.gender,
      promotion: doctor?.promotion ? true : false,
      website: doctor?.website,
      calling_number: doctor?.phones[0] || null,
      emails: doctor?.emails[0] || null,
      phones: doctor?.phones[0] || null,
      answers: await this.getAnswersOfDoctor(doctor?.id),
      memberships: doctor?.memberships || [],
      awards: doctor?.awards?.name ? doctor?.awards : [],
      registrations: doctor?.registrations ? doctor?.registrations : [],
      citations: doctor?.citations?.paper_name ? doctor?.citations : [],
      city: { name: doctor?.city_name, slug: doctor?.city_slug },
      educations: doctor?.educations ? doctor?.educations : [],
      experience: this.getDoctorExperience(doctor?.experience),
      specializations: await this.getDoctorSpecializations(doctor?.id),
      services: await this.getDoctorServices(doctor?.id),
    };
    const facilities = await this.getFacility(doctor?.facilitySlug, doctorSlug);

    return {
      doctor: result,
      facilities: facilities,
      title: this.page?.title
        ? this.page.title
        : result?.specializations?.length > 0
        ? `${result?.full_name} - ${result?.specializations[0].adjective} in ${doctor?.city_name} | ClinicSpots`
        : `${result?.full_name} - ${doctor?.city_name} | ClinicSpots`,
      description: this.getPageDescription(
        result?.full_name,
        result?.specializations[0],
        doctor?.city_name,
        facilities[0].name
      ),
      canonical_url: await this.canonical_url(),
      keyword: !this?.page?.meta_data["keywords"]
        ? "demo"
        : this?.page?.meta_data["keywords"].join(),
      lead_form_source: this.getLeadFormSource(
        doctor.city_slug,
        result.specializations,
        doctorSlug
      ),
      contact_number: doctor?.promotion ? doctor?.phone : "+91-8451897419",
      breadcrumbs: this.getBreadcrumbs(
        result.full_name,
        result?.specializations,
        doctorSlug,
        doctor?.city_name,
        doctor?.city_slug
      ),
      specialization_links: this.getSpecializationLinks(
        result.specializations,
        doctor?.city_slug
      ),
      relevant_links: this.getRelevantLinks(result.specializations, facilities),
    };
  }

  getDoctorExperience(
    experience: {
      role: string;
      organization: string;
      started_at: string;
      ended_at: string;
    }[]
  ) {
    let years: number[] = [];
    experience.forEach((exp) => {
      let encodedYear = exp.started_at.slice(14);

      let b = Buffer.from(encodedYear, "base64");
      let s = parseInt(b.toString());
      years.push(s);
    });
    const min = Math.min(...years);
    const experienceYear = new Date().getFullYear() - min;
    return experienceYear > 1
      ? `${experienceYear} years of experience`
      : `${experienceYear} year of experience`;
  }

  async getAnswersOfDoctor(doctorId: number) {
    const answers = await getQueryManager()
      .createQueryBuilder(Answer, "answer")
      .select([
        "answer.body AS answer",
        "question.body AS question",
        "quesSlug.slug AS slug",
        "question.patient_age as patient_age",
        "question.patient_gender as patient_gender",
      ])
      .innerJoin("answer.question", "question")
      .innerJoin(
        "question.slug",
        "quesSlug",
        "quesSlug.sluggable_type = 'Question'"
      )
      .where(
        "answer.author_id = :doctorId AND answer.author_type = 'Doctor' AND answer.status_id = 1 ",
        {
          doctorId: doctorId,
        }
      )
      .orderBy("answer.created_at", "DESC")
      .limit(10)
      .getRawMany();

    let arr: {
      body: string;
      question: {
        body: string;
        url: string;
        meta_text: string;
      };
    }[] = [];

    if (answers.length > 0) {
      answers.forEach((answer) => {
        let result = {
          body: "",
          question: {
            body: "",
            url: "",
            meta_text: "",
          },
        };
        result.body = answer?.answer;
        result.question.body = answer?.question;
        result.question.url = `/question/${answer?.slug}`;
        result.question.meta_text =
          answer?.patient_age && answer?.patient_gender
            ? `${answer?.patient_gender} | ${answer?.patient_age} `
            : "";
        arr.push(result);
      });
    }
    return arr;
  }

  getRelevantLinks(
    specializations: {
      id: number;
      name: string;
      common_name: string;
      adjective: string;
      description: string;
      slug: string;
    }[],
    facilities: Facility[]
  ) {
    let result = {
      label: "Relevant Pages",
      links: {},
    };
    specializations.forEach((specialization) => {
      facilities.forEach((facility) => {
        if (
          specialization?.slug &&
          facility?.city?.slug &&
          facility?.area?.slug
        ) {
          if (Object.keys(result.links).length >= 5) return result;
          result.links[
            `${specialization.adjective} in ${facility.area.name}`
          ] = `/${specialization.slug}/${facility.city.slug}/${facility.area.slug}`;
        } else if (specialization?.slug && facility?.city?.slug) {
          if (Object.keys(result.links).length >= 5) return result;
          result.links[
            `${specialization.adjective} in ${facility.city.name}`
          ] = `/${specialization.slug}/${facility.city.slug}`;
        }
      });
    });
    facilities.forEach((facility) => {
      if (facility?.area?.nearby_localities) {
        facility.area.nearby_localities.forEach((nearbyArea) => {
          if (
            nearbyArea?.slug &&
            facility?.city?.slug &&
            specializations[0]?.slug
          ) {
            if (Object.keys(result.links).length >= 5) return result;
            result.links[
              `${specializations[0].adjective} in ${nearbyArea.name}`
            ] = `/${specializations[0].slug}/${facility.city.slug}/${nearbyArea.slug}`;
          }
        });
      }
    });

    return result;
  }

  getSpecializationLinks(
    specializations: {
      id: number;
      name: string;
      common_name: string;
      adjective: string;
      description: string;
      slug: string;
    }[],
    citySlug: string
  ) {
    let result = {
      label: null,
      links: {},
    };
    specializations.forEach((specialization) => {
      result.links[
        `${specialization.adjective}`
      ] = `/${specialization.slug}/${citySlug}`;
    });
    return result;
  }

  getBreadcrumbs(
    full_name: string,
    specializations: {
      id: number;
      name: string;
      common_name: string;
      adjective: string;
      description: string;
      slug: string;
    }[],
    doctor_slug: string,
    city_name: string,
    city_slug: string
  ) {
    let breadcrumbs = {};
    if (specializations.length > 0) {
      breadcrumbs["Home"] = "/";
      breadcrumbs[specializations[0].adjective + " in " + city_name] =
        "/" + specializations[0].slug + "/" + city_slug;
      breadcrumbs[full_name] = doctor_slug;
    } else {
      breadcrumbs["Home"] = "/";
      breadcrumbs[full_name] = doctor_slug;
    }
    return breadcrumbs;
  }

  getLeadFormSource(
    city_slug: string,
    specializations: {
      id: number;
      name: string;
      common_name: string;
      adjective: string;
      description: string;
      slug: string;
    }[],
    doctor_slug: string
  ) {
    let lead_form_source = {
      source: "",
      service: null,
      specialization: {
        id: 0,
        name: "",
      },
    };
    lead_form_source.source = `${city_slug}-${doctor_slug}`;
    if (specializations.length >= 1) {
      lead_form_source.specialization.name = specializations[0].adjective;
      lead_form_source.specialization.id = specializations[0].id;
    }

    return lead_form_source;
  }

  async canonical_url() {
    const frontendHost = config.app.frontend_host;
    const frontendPath = await cls.get("X-PUBLIC-URL");

    return this?.page?.canonical_url || `${frontendHost}${frontendPath || ""}`;
  }

  getPageDescription(
    doctor_name: string,
    specialization: {
      id: number;
      name: string;
      common_name: string;
      adjective: string;
      description: string;
      slug: string;
    },
    city_name: string,
    facility_name: string
  ) {
    if (this.page?.description) {
      return this.page.description;
    } else if (specialization) {
      if (facility_name) {
        return `${doctor_name} - ${specialization.adjective} in ${city_name}. View education, awards, and specialities for ${doctor_name}. Associated with ${facility_name}.`;
      }
      return `${doctor_name} - ${specialization.adjective} in ${city_name}. View education, awards, and specialities for ${doctor_name}.`;
    } else {
      if (facility_name) {
        return `${doctor_name} - ${city_name}. View education, awards, and specialities for ${doctor_name}. Associated with ${facility_name}.`;
      }
      return `${doctor_name} - ${city_name}. View education, awards, and specialities for ${doctor_name}.`;
    }
    //TODO(if any error occurs then write this code by changing the if conditions)

    // if (isset($doctor->visits[0])) {
    // 	return "{$doctor->full_name} - {$doctor->specializations[0]->adjective} in {$doctor->city->name}. View education, awards, and specialities for {$doctor->full_name}. Associated with {$doctor->visits[0]->name}.";
    // }
    // return "{$doctor->full_name} - {$doctor->specializations[0]->adjective} in {$doctor->city->name}. View education, awards, and specialities for {$doctor->full_name}";
  }

  async getFacility(facilitySlugs: string[], doctorSlug: string) {
    let result: Facility[] = [];

    for (let facilitySlug of facilitySlugs) {
      let obj: any = {};
      const facility = await this.facilityRepo.profile(facilitySlug);

      const Logo = _.uniqBy(
        facility?.media,
        function (obj: { name: string; purpose: string }) {
          return obj.name;
        }
      ).filter((obj) => {
        return obj.purpose === "logo";
      });

      obj.logo =
        Logo.length > 0
          ? {
              url: getImageUrl(Logo?.[0]?.name, "facility_profile_desktop"),
              alt_text: `${facility.name}'s logo`,
            }
          : {};

      obj.id = facility?.id;
      obj.name = facility?.name;
      obj.slug = facility?.slug;
      obj.url = facility?.url;
      let fullAddress = " ";
      if (facility?.address_line) fullAddress = `${facility?.address_line}`;

      if (facility?.additional_address_line && fullAddress.length > 0)
        fullAddress = `${fullAddress}, ${facility?.additional_address_line}`;

      if (facility?.additional_address_line && fullAddress.length === 0)
        fullAddress = `${facility?.additional_address_line}`;

      if (facility?.landmark && fullAddress.length > 0)
        fullAddress = `${fullAddress}, ${facility?.landmark}`;

      if (facility?.landmark && fullAddress.length === 0)
        fullAddress = `${facility?.landmark}`;
      obj.full_address = fullAddress;
      obj.calling_number = facility?.phone;
      obj.map_link =
        facility?.latitude && facility?.longitude
          ? `https://www.google.com/maps?saddr=My+Location&daddr=${facility?.latitude},${facility?.longitude}`
          : null;
      obj.is_published = facility?.status_id === 1 ? true : false;

      obj.city = {
        name: facility?.city_name,
        slug: (await this.slugRepo.getSlugOfCity(facility?.city_id))?.slug,
      };
      obj.area = {};
      obj.area.name = facility?.area?.name;
      obj.area.slug = (
        await this.slugRepo.getSlugOfArea(facility?.area_id)
      )?.slug;
      obj.area.city = {};
      obj.area.city["name"] = facility?.city_name;
      obj.area.nearby_localities = facility?.area?.meta_data?.nearby_localities;

      let doctor = await getQueryManager()
        .createQueryBuilder(DoctorVisit, "dv")
        .select([
          "dv.fee AS fee",
          "dv.on_call AS on_call",
          "dv.visiting_hours AS visiting_hours",
          "slug.slug AS slug",
        ])
        .innerJoin("dv.doctor", "doctor", "doctor.id = dv.doctor_id")
        .innerJoin("doctor.slug", "slug", "slug.sluggable_type ='Doctor'")
        .where("slug.slug = :slug", { slug: doctorSlug })

        .getRawMany();

      doctor = doctor.map((obj) => {
        return {
          on_call: obj.on_call === 1 ? true : false,
          visiting_hours: obj.visiting_hours.display,
          availability: this.getAvailabilityAttribute(obj.visiting_hours),
          ..._.omit(obj, ["on_call", "visiting_hours", "availability"]),
        };
      });
      obj.fee = doctor[0].fee;
      obj.on_call = doctor[0].on_call;
      obj.visiting_hours = doctor[0].visiting_hours;
      obj.availability = doctor[0].availability;

      result.push(obj);
    }

    return result;
  }
  //todo(type of time12 variable)
  convertTime12to24 = (time12h: any) => {
    const [time, modifier] = time12h.split(" ");

    let [hours, minutes] = time.split(":");

    if (hours === "12") {
      hours = "00";
    }

    if (modifier === "pm") {
      hours = parseInt(hours, 10) + 12;
    }

    return `${hours}:${minutes}`;
  };

  find_available_now(times) {
    let flag = false;
    let now = new Date();
    let last_leaving_time = 0;
    let temp_array = {};
    let text = now.toLocaleTimeString();
    let currentTimeIn24hrs = this.convertTime12to24(text);
    let currentTimeInMilliSeconds =
      Number(currentTimeIn24hrs.split(":")[0]) * 60 * 60 * 1000 +
      Number(currentTimeIn24hrs.split(":")[1]) * 60 * 1000;
    times.forEach((time) => {
      let vis = this.convertTime12to24(time.visiting_time);

      let lea = this.convertTime12to24(time.leaving_time);
      let visiting_time =
        Number(vis.split(":")[0]) * 60 * 60 * 1000 +
        Number(vis.split(":")[1]) * 60 * 1000;
      let leaving_time =
        Number(lea.split(":")[0]) * 60 * 60 * 1000 +
        Number(lea.split(":")[1]) * 60 * 1000;

      if (
        visiting_time <= currentTimeInMilliSeconds &&
        currentTimeInMilliSeconds <= leaving_time
      ) {
        if (leaving_time - currentTimeInMilliSeconds > 7200000) {
          temp_array = { message: "Available Now" };
        } else {
          temp_array = {
            message: `Available till ${time.leaving_time}`,
          };
        }
        flag = true;
      }
      last_leaving_time =
        leaving_time > last_leaving_time ? leaving_time : last_leaving_time;
    });
    if (!flag) {
      if (currentTimeInMilliSeconds > last_leaving_time) {
        temp_array = {
          message: "Visits next on",
        };
      } else {
        temp_array = {
          message: "Available today",
          time: times,
        };
      }
    }

    return temp_array;
  }

  getAvailabilityAttribute(visiting_hours) {
    let result = {};
    if (visiting_hours.available) {
      let todayDate = new Date();
      /** For sorting open hours in order */
      let days: any = [
        "Sunday",
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
      ]; // Defining the order of days in a week
      let todayDay = days[todayDate.getDay()];
      let flag = true;

      if (visiting_hours.available[todayDay]) {
        let result: any = this.find_available_now(
          visiting_hours.available[todayDay]
        );
        if (result.message == "Visits next on") {
          flag = false;
        }
      }
      let daysNew = [];
      if (!visiting_hours.available[todayDay] || flag == false) {
        daysNew = daysNew.concat(
          days.slice(todayDate.getDay() + 1, days.length),
          days.slice(0, todayDate.getDay())
        );

        for (let i = 0; i < daysNew.length; i++) {
          if (visiting_hours.available[daysNew[i]]) {
            result = {
              message: "Next available - " + daysNew[i],
              time: visiting_hours.available[daysNew[i]],
            };
            break;
          }
        }
      }
    }

    return result;
  }

  async getDoctorSpecializations(doctorId: number) {
    const specializations = await getQueryManager()
      .createQueryBuilder(SpecializationOwner, "specOwner")
      .select([
        // "specOwner.id",
        "spec.id as id",
        "spec.name as name",
        "spec.common_name as common_name",
        "spec.adjective as adjective",
        "spec.description as description",
        "slug.slug as slug",
      ])
      .leftJoin(Specialization, "spec", "spec.id = specOwner.specialization_id")
      .where(
        "specOwner.specialization_owners_id = :doctorId AND specOwner.specialization_owners_type = 'Doctor'",
        { doctorId }
      )
      .leftJoin("spec.slug", "slug", "slug.sluggable_type = 'Specialization'")
      .getRawMany();
    return specializations;
  }

  async getDoctorServices(doctorId: number) {
    const specializations = await getQueryManager()
      .createQueryBuilder(ServiceProvider, "serProvider")
      .select(["service.name as name", "service.description as description"])
      .leftJoin(Service, "service", "service.id = serProvider.service_id")
      .where(
        "serProvider.service_providers_id = :doctorId AND serProvider.service_providers_type = 'Doctor'",
        { doctorId }
      )
      .getRawMany();
    return specializations;
  }
}

export default DoctorService;
