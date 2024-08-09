import { container } from "../loaders/container";

export default class internalLinkingService {
  protected doctorRepo = container.cradle.doctorRepo;
  protected doctorService = container.cradle.doctorService;

  async getDoctorInternalLinkings(doctorSlug: string) {
    const doctor = await this.doctorRepo.getDoctorCityId(doctorSlug);
    const specializations = await this.doctorRepo.getDoctorSpecializations(
      doctor?.id
    );
    const services = await this.doctorRepo.getDoctorServices(doctor?.id);
    console.log(specializations, services);
    const internalLinkings = await Promise.all([
      this.doctorService.getRelatedSpecializationLocationLinks(
        specializations?.[0],
        null,
        doctor?.city_id,
        "DOCTOR_PROFILE_AREA",
        null
      ),
      this.doctorService.getRelatedSpecializationLocationLinks(
        specializations?.[0],
        services?.[0],
        doctor?.city_id,
        "DOCTOR_PROFILE_CITY",
        null
      ),
      this.doctorService.getServiceBasedLinks(
        services?.[0],
        specializations?.[0],
        "DOCTOR_PROFILE",
        doctor?.city_id
      ),
      this.doctorService.getSpecializationLinksByLocation(
        null,
        specializations?.[0],
        doctor?.city_id,
        "DOCTOR_PROFILE"
      ),
    ]);
    return internalLinkings;
  }
}
