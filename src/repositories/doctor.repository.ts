//todo(bio is left)
import { getQueryManager } from "../core/dataLayes/manager";
import {
  Doctor,
  Area,
  DoctorVisit,
  Facility,
  Service,
  ServiceProvider,
} from "../entity";
class DoctorRepository {
  async getDoctorBySlug(doctorSlug: string) {
    const doctor = await getQueryManager()
      .createQueryBuilder(Doctor, "doctor")
      .select([
        "doctor.id as id",
        "doctor.title_name AS title_name",
        "doctor.first_name AS first_name",
        "doctor.middle_name AS middle_name",
        "doctor.last_name AS last_name",
        "doctor.gender AS gender",
        "doctor.phone AS phone",
        "doctor.city_id AS city_id",
        "doctor.website AS website",
        "doctor.bio AS bio",
        "doctor.promotion AS promotion",
        "city.name AS city_name",
        "citySlug.slug AS city_slug",
        "JSON_ARRAYAGG(facilitySlug.slug) as facilitySlug",
        "JSON_ARRAYAGG(docEmail.email) AS emails",
        "JSON_ARRAYAGG(docPhone.phone) AS phones",
        "JSON_ARRAYAGG(doctorMembership.name)as memberships",
        "COALESCE(JSON_ARRAYAGG(JSON_OBJECT('name', docAward.name, 'year', docAward.year)))as awards",
        "JSON_ARRAYAGG(JSON_OBJECT('council_name', docRegistration.council_name, 'year_registered', docRegistration.year_registered, 'registration_number', docRegistration.registration_number))as registrations",
        "JSON_ARRAYAGG(JSON_OBJECT('paper_name', citation.paper_name, 'paper_link', citation.paper_link, 'published_year', citation.published_year))as citations",
        "JSON_ARRAYAGG(JSON_OBJECT('role', doctorExperience.role, 'organization', doctorExperience.organisation, 'started_at', doctorExperience.started_at, 'ended_at', doctorExperience.ended_at)) as experience",
        "JSON_ARRAYAGG(JSON_OBJECT('field_of_study',docEducation.field_of_study,'course',docEducation.course,'college',docEducation.college,'graduation_year',docEducation.graduation_year)) AS educations",
      ])
      .innerJoin("doctor.slug", "slug", "slug.slug = :doctorSlug", {
        doctorSlug,
      })
      .leftJoin("doctor.doctorEmail", "docEmail")
      .leftJoin("doctor.doctorEducation", "docEducation")
      .leftJoin("doctor.doctorExperience", "doctorExperience")
      .leftJoin("doctor.doctorMembership", "doctorMembership")
      .leftJoin(
        "doctor.doctorAward",
        "docAward",
        "docAward.doctor_id = doctor.id"
      )
      .leftJoin("doctor.doctorRegistration", "docRegistration")
      .leftJoin("doctor.doctorPhone", "docPhone")
      .leftJoin("doctor.doctorCitation", "docCitation")
      .leftJoin("docCitation.citation", "citation")
      .leftJoin("doctor.city", "city")
      .leftJoin("city.slug", "citySlug", "citySlug.sluggable_type = 'City'")
      .leftJoin("doctor.doctorVisits", "docVisits")
      .leftJoin("docVisits.facility", "facility")
      .leftJoin(
        "facility.slug",
        "facilitySlug",
        "facilitySlug.sluggable_type = 'Facility' "
      )
      .where("slug.sluggable_type = 'Doctor' AND slug.sluggable_id = doctor.id")
      .getRawOne();
    return doctor;
  }

  async nearByAreaIds(areaId: number) {
    const metadata = await getQueryManager()
      .createQueryBuilder(Area, "area")
      .select(["area.metadata"])
      .where("id = :areaId", { areaId })
      .getRawOne();
    const nearByAreaIds = metadata?.area_metadata?.nearby_localities?.map(
      (obj: { id: number }) => {
        return obj.id;
      }
    );
    nearByAreaIds.push(areaId);
    return nearByAreaIds;
  }

  async getAreaDoctorIds(areaId: number, serviceId: number, doctorId: number) {
    try {
      const areaIds = await this.nearByAreaIds(areaId);

      let doctorIds: any = await getQueryManager()
        .createQueryBuilder(DoctorVisit, "doctor_visits")
        .select(["doctor.id AS doctorId"])
        .innerJoin(
          "doctor_visits.facility",
          "facility",
          "facility.area_id IN (:areaIds)",
          {
            areaIds,
          }
        )
        .innerJoin("doctor_visits.doctor", "doctor", "doctor.status_id = 1")
        .innerJoin(
          ServiceProvider,
          "sp",
          "sp.service_providers_id = doctor.id AND sp.service_providers_type = 'Doctor'"
        )
        .where("facility.deleted_at IS NULL")
        .andWhere("sp.service_id = :serviceId", {
          serviceId,
        })
        .groupBy("doctor.id")
        .orderBy("doctor.points", "DESC")
        .getRawMany<{
          doctorId: number;
        }>();
      doctorIds = doctorIds.map((obj: any) => {
        return obj.doctorId;
      });
      const MyPosition = doctorIds.indexOf(doctorId) + 1;
      return { doctorIds, myPosition: MyPosition };
    } catch (error) {
      console.log(error);
    }
  }

  async getListingPages(doctorId: number) {
    try {
      const result = await getQueryManager()
        .createQueryBuilder(Area, "area")
        .select(["area.name", "area.id", "service.name", "service.id"])
        .innerJoin(Facility, "facility", "facility.area_id = area.id")
        .innerJoin(
          DoctorVisit,
          "dv",
          "dv.facility_id = facility.id AND dv.doctor_id = :doctorId",
          { doctorId }
        )
        .innerJoin(
          ServiceProvider,
          "sp",
          "sp.service_providers_id = dv.doctor_id AND sp.service_providers_type = 'Doctor'"
        )
        .innerJoin(Service, "service", "service.id = sp.service_id")
        .getRawMany();
      return result;
    } catch (error) {}
  }
}

export default DoctorRepository;
