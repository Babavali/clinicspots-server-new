import _ from "lodash";
import { container } from "../loaders/container";
import { FilteringObj } from "../utils/type";
import { ENTITY } from "../utils/enums/entity.enum";
import { VIEWS_TYPE } from "../utils/enums/viewsType.enum";
import { PageDto, PageMetaDto, PageOptionsDto } from "../dtos";
import { getImageUrl } from "./image.service";

export default class AnalyticsService {
  protected validatePageSlugs = container.cradle.validatePageTypeAndSlugs;
  protected slugRepo = container.cradle.slugRepo;
  protected specializationRepo = container.cradle.specializationRepo;
  protected serviceRepo = container.cradle.serviceRepository;
  protected areaRepo = container.cradle.areaRepo;
  protected leadRepo = container.cradle.leadRepository;
  protected categoryRepo = container.cradle.categoryRepo;
  protected utilityRepo = container.cradle.utilityRepository;
  protected doctorRepo = container.cradle.doctorRepo;
  protected facilityRepo = container.cradle.facilityRepo;
  protected doctorService = container.cradle.doctorService;

  async getDoctorAnalytics(
    doctorKey: string,
    filteringObj: FilteringObj,
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      const doctor = await this.doctorRepo.getDoctorByUUIDKey(doctorKey);

      if (!doctor) {
        throw new Error("Doctor not found");
      }

      const doctorListedUrls = await this.doctorRepo.getDoctorListedUrls(
        doctor.doctor_id
      );

      let calls = 0;
      let enquiries = 0;
      let specializations: any;
      let facilities: any;
      let doctorImpressionCount: any;
      let doctorViewCount: any;
      let doctorTotalClicks: any;
      let analytics: any;
      let productPageDoctorImpressionCount: any;
      let productPageDoctorViewCount: any;
      let productPageDoctorTotalClicks: any;
      let customUrls: any;

      if (doctorListedUrls?.url && doctorListedUrls?.url?.length > 0) {
        let urls = doctorListedUrls.url;
        customUrls = urls;
        const urlPageMetaDto = new PageMetaDto({
          total: urls.length,
          pageOptionsDto,
        });
        urls = urls.slice(
          pageOptionsDto.skip,
          pageOptionsDto.skip + pageOptionsDto.perPage
        );
        analytics = await Promise.all(
          urls.map(async (url) => {
            const callNowClicks = (
              await this.doctorRepo.getDoctorActionables(
                doctor.doctor_id,
                "CALL_NOW",
                filteringObj,
                url
              )
            )?.length;

            const enquireNowClicks = (
              await this.doctorRepo.getDoctorActionables(
                doctor.doctor_id,
                "ENQUIRE_NOW",
                filteringObj,
                url
              )
            )?.length;

            const submitButtonClicks = (
              await this.doctorRepo.getDoctorActionables(
                doctor.doctor_id,
                "SUBMIT",
                filteringObj,
                url
              )
            )?.length;

            const profileViews =
              (
                await this.utilityRepo.getViewCount(
                  doctor.doctor_id,
                  ENTITY.DOCTOR,
                  VIEWS_TYPE.VIEW,
                  filteringObj,
                  url
                )
              ).view_count || 0;

            return {
              url,
              call_now_clicks: callNowClicks || 0,
              enquire_now_clicks: enquireNowClicks || 0,
              submit_button_clicks: submitButtonClicks || 0,
              profile_views: parseInt(profileViews as string, 10) || 0,
              total_clicks:
                (callNowClicks ? callNowClicks : 0) +
                  (enquireNowClicks ? enquireNowClicks : 0) +
                  (submitButtonClicks ? submitButtonClicks : 0) +
                  parseInt(profileViews as string, 10) || 0,
              impressions:
                parseInt(
                  (
                    await this.utilityRepo.getViewCount(
                      doctor.doctor_id,
                      ENTITY.DOCTOR,
                      VIEWS_TYPE.IMPRESSION,
                      filteringObj,
                      url
                    )
                  ).view_count as string,
                  10
                ) || 0,
            };
          })
        );

        analytics.forEach((data) => {
          calls += data.call_now_clicks;
          enquiries += data.enquire_now_clicks + data.submit_button_clicks;
        });
        analytics = new PageDto(analytics, urlPageMetaDto);
      }

      doctorViewCount =
        (
          await this.utilityRepo.getViewCount(
            doctor.doctor_id,
            ENTITY.DOCTOR,
            VIEWS_TYPE.VIEW,
            filteringObj,
            null
          )
        ).view_count || 0;

      productPageDoctorViewCount =
        (
          await this.utilityRepo.getViewCount(
            doctor.doctor_id,
            ENTITY.DOCTOR,
            VIEWS_TYPE.VIEW,
            filteringObj,
            null,
            customUrls
          )
        ).view_count || 0;

      doctorImpressionCount =
        (
          await this.utilityRepo.getViewCount(
            doctor.doctor_id,
            ENTITY.DOCTOR,
            VIEWS_TYPE.IMPRESSION,
            filteringObj,
            null
          )
        ).view_count || 0;

      productPageDoctorImpressionCount =
        (
          await this.utilityRepo.getViewCount(
            doctor.doctor_id,
            ENTITY.DOCTOR,
            VIEWS_TYPE.IMPRESSION,
            filteringObj,
            null,
            customUrls
          )
        ).view_count || 0;

      doctorTotalClicks = (
        await this.doctorRepo.getDoctorActionables(
          doctor.doctor_id,
          null,
          filteringObj,
          null
        )
      )?.length;

      productPageDoctorTotalClicks = (
        await this.doctorRepo.getDoctorActionables(
          doctor.doctor_id,
          null,
          filteringObj,
          null,
          customUrls
        )
      )?.length;

      facilities = await Promise.all(
        doctor.facilities.map(async (facility) => {
          const facilityViewCount =
            (
              await this.utilityRepo.getViewCount(
                facility.id,
                ENTITY.FACILITY,
                VIEWS_TYPE.VIEW,
                filteringObj,
                null
              )
            ).view_count || 0;

          const facilityImpressionCount =
            (
              await this.utilityRepo.getViewCount(
                facility.id,
                ENTITY.FACILITY,
                VIEWS_TYPE.IMPRESSION,
                filteringObj,
                null
              )
            ).view_count || 0;

          const callNowClicks =
            (
              await this.facilityRepo.getFacilityActionables(
                facility.id,
                "CALL_NOW",
                filteringObj
              )
            )?.length || 0;

          const enquireNowClicks =
            (
              await this.facilityRepo.getFacilityActionables(
                facility.id,
                "ENQUIRE_NOW",
                filteringObj
              )
            )?.length || 0;

          const submitButtonClicks =
            (
              await this.facilityRepo.getFacilityActionables(
                facility.id,
                "SUBMIT",
                filteringObj
              )
            )?.length || 0;

          return {
            ...facility,
            total_clicks:
              parseInt(facilityViewCount as string, 10) +
                callNowClicks +
                enquireNowClicks +
                submitButtonClicks || 0,
            profile_views: parseInt(facilityViewCount as string, 10) || 0,
            impressions: parseInt(facilityImpressionCount as string, 10) || 0,
            calls: callNowClicks || 0,
            enquiries: enquireNowClicks + submitButtonClicks || 0,
          };
        })
      );

      const doctorSpecializations =
        await this.doctorRepo.getDoctorSpecializations(doctor.doctor_id);

      specializations = doctorSpecializations.map((specialization) => {
        return specialization?.name;
      });

      return {
        id: doctor.doctor_id,
        full_name:
          `${doctor.doctor_first_name} ${doctor.doctor_last_name}`.trim(),
        display_picture: doctor?.media
          ? {
              url: getImageUrl(doctor.media),
              alt_text: `${doctor.doctor_first_name}'s logo`,
            }
          : {},
        city_name: doctor.city_name,
        specializations:
          specializations?.filter((value) => value !== null) || [],
        total_clicks:
          doctorTotalClicks + parseInt(doctorViewCount as string, 10) || 0,
        product_page_total_clicks:
          productPageDoctorTotalClicks +
            parseInt(productPageDoctorViewCount as string, 10) || 0,
        profile_views: parseInt(doctorViewCount as string, 10) || 0,
        product_page_profile_views:
          parseInt(productPageDoctorViewCount as string, 10) || 0,
        impressions: parseInt(doctorImpressionCount as string, 10) || 0,
        product_page_impressions:
          parseInt(productPageDoctorImpressionCount as string, 10) || 0,
        calls: calls || 0,
        enquiries: enquiries || 0,
        url: analytics || [],
        facilities: facilities || [],
      };
    } catch (error: any) {
      throw error;
    }
  }

  async getFacilityAnalytics(
    facilityKey: string,
    filteringObj: FilteringObj,
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      const facility = await this.facilityRepo.getFacilityByUUIDKey(
        facilityKey
      );

      if (!facility) {
        throw new Error("Facility not found");
      }

      const facilityListedUrls = await this.facilityRepo.getFacilityListedUrls(
        facility.facility_id
      );

      let calls = 0;
      let enquiries = 0;
      let facilityImpressionCount: any;
      let facilityViewCount: any;
      let facilityTotalClicks: any;
      let analytics: any;
      let productPageFacilityImpressionCount: any;
      let productPageFacilityViewCount: any;
      let productPageFacilityTotalClicks: any;
      let customUrls: any;
      if (facilityListedUrls?.url && facilityListedUrls?.url?.length > 0) {
        let urls = facilityListedUrls.url;
        customUrls = urls;
        const urlPageMetaDto = new PageMetaDto({
          total: urls.length,
          pageOptionsDto,
        });
        urls = urls.slice(
          pageOptionsDto.skip,
          pageOptionsDto.skip + pageOptionsDto.perPage
        );

        analytics = await Promise.all(
          urls.map(async (url) => {
            const callNowClicks = (
              await this.facilityRepo.getFacilityActionables(
                facility.facility_id,
                "CALL_NOW",
                filteringObj,
                url
              )
            )?.length;
            const enquireNowClicks = (
              await this.facilityRepo.getFacilityActionables(
                facility.facility_id,
                "ENQUIRE_NOW",
                filteringObj,
                url
              )
            )?.length;
            const submitButtonClicks = (
              await this.facilityRepo.getFacilityActionables(
                facility.facility_id,
                "SUBMIT",
                filteringObj,
                url
              )
            )?.length;
            const profileViews =
              (
                await this.utilityRepo.getViewCount(
                  facility.facility_id,
                  ENTITY.FACILITY,
                  VIEWS_TYPE.VIEW,
                  filteringObj,
                  url
                )
              ).view_count || 0;

            return {
              url,
              call_now_clicks: callNowClicks || 0,
              enquire_now_clicks: enquireNowClicks || 0,
              submit_button_clicks: submitButtonClicks || 0,
              profile_views: parseInt(profileViews as string, 10) || 0,
              total_clicks:
                (callNowClicks ? callNowClicks : 0) +
                  (enquireNowClicks ? enquireNowClicks : 0) +
                  (submitButtonClicks ? submitButtonClicks : 0) +
                  parseInt(profileViews as string, 10) || 0,
              impressions:
                parseInt(
                  (
                    await this.utilityRepo.getViewCount(
                      facility.facility_id,
                      ENTITY.FACILITY,
                      VIEWS_TYPE.IMPRESSION,
                      filteringObj,
                      url
                    )
                  ).view_count as string,
                  10
                ) || 0,
            };
          })
        );

        analytics.forEach((data) => {
          calls += data.call_now_clicks;
          enquiries += data.enquire_now_clicks + data.submit_button_clicks;
        });
        analytics = new PageDto(analytics, urlPageMetaDto);
      }
      facilityViewCount =
        (
          await this.utilityRepo.getViewCount(
            facility.facility_id,
            ENTITY.FACILITY,
            VIEWS_TYPE.VIEW,
            filteringObj,
            null
          )
        ).view_count || 0;

      productPageFacilityViewCount =
        (
          await this.utilityRepo.getViewCount(
            facility.facility_id,
            ENTITY.FACILITY,
            VIEWS_TYPE.VIEW,
            filteringObj,
            null,
            customUrls
          )
        ).view_count || 0;

      facilityImpressionCount =
        (
          await this.utilityRepo.getViewCount(
            facility.facility_id,
            ENTITY.FACILITY,
            VIEWS_TYPE.IMPRESSION,
            filteringObj,
            null
          )
        ).view_count || 0;

      productPageFacilityImpressionCount =
        (
          await this.utilityRepo.getViewCount(
            facility.facility_id,
            ENTITY.FACILITY,
            VIEWS_TYPE.IMPRESSION,
            filteringObj,
            null,
            customUrls
          )
        ).view_count || 0;

      facilityTotalClicks = (
        await this.facilityRepo.getFacilityActionables(
          facility.facility_id,
          null,
          filteringObj,
          null
        )
      )?.length;

      productPageFacilityTotalClicks = (
        await this.facilityRepo.getFacilityActionables(
          facility.facility_id,
          null,
          filteringObj,
          null,
          customUrls
        )
      )?.length;

      // const doctorSpecializations =
      //   await this.doctorRepo.getDoctorSpecializations(facility.facility_id);
      // specializations = doctorSpecializations.map((specialization) => {
      //   return specialization?.name;
      // });

      return {
        id: facility.facility_id,
        full_name: `${facility.facility_name}`.trim(),
        display_picture: facility?.media
          ? {
              url: getImageUrl(facility.media),
              alt_text: `${facility.facility_name}'s logo`,
            }
          : {},
        city_name: facility.city_name,
        specializations: [],
        // specializations?.filter((value) => value !== null) || [],
        total_clicks:
          facilityTotalClicks + parseInt(facilityViewCount as string, 10) || 0,
        product_page_total_clicks:
          productPageFacilityTotalClicks +
            parseInt(productPageFacilityViewCount as string, 10) || 0,
        profile_views: parseInt(facilityViewCount as string, 10) || 0,
        product_page_profile_views:
          parseInt(productPageFacilityViewCount as string, 10) || 0,
        impressions: parseInt(facilityImpressionCount as string, 10) || 0,
        product_page_impressions:
          parseInt(productPageFacilityImpressionCount as string, 10) || 0,
        calls: calls || 0,
        enquiries: enquiries || 0,
        url: analytics || [],
      };
    } catch (error: any) {
      throw error;
    }
  }

  async getOrganizationAnalytics(
    orgKey: string,
    filteringObj: FilteringObj,
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      const organization = await this.utilityRepo.getOrganizationIdByUUIDKey(
        orgKey
      );

      if (!organization) {
        throw new Error("Organization not found");
      }

      if (filteringObj.doctor_id) {
        const doctorWidgetKey = await this.doctorRepo.getDoctorUUIDKeyById(
          filteringObj.doctor_id
        );
        return await this.doctorService.getDoctorAnalytics(
          doctorWidgetKey.widgetKey,
          filteringObj,
          pageOptionsDto
        );
      }

      const facilityIds = (
        await this.facilityRepo.getFacilityByOrganizationId(
          organization.id,
          filteringObj
        )
      ).map((fac) => fac.id);

      let facilityListedUrls: any[] = [];

      await Promise.all(
        facilityIds.map(async (id) => {
          facilityListedUrls.push(
            (await this.facilityRepo.getFacilityListedUrls(id)).url
          );
        })
      );

      facilityListedUrls = facilityListedUrls.filter((url) => url);

      let calls = 0;
      let enquiries = 0;
      let facilityImpressionCount: any;
      let facilityViewCount: any;
      let facilityTotalClicks: any;
      let analytics: any;
      let productPageFacilityImpressionCount: any;
      let productPageFacilityViewCount: any;
      let productPageFacilityTotalClicks: any;
      let customUrls: any;
      if (facilityListedUrls.length > 0) {
        let urls = facilityListedUrls;
        customUrls = urls;
        const urlPageMetaDto = new PageMetaDto({
          total: urls.length,
          pageOptionsDto,
        });
        urls = urls.slice(
          pageOptionsDto.skip,
          pageOptionsDto.skip + pageOptionsDto.perPage
        );

        analytics = await Promise.all(
          urls.map(async (url) => {
            const callNowClicks = (
              await this.facilityRepo.getOrganizationFacilityActionables(
                facilityIds,
                "CALL_NOW",
                filteringObj,
                url
              )
            )?.length;
            const enquireNowClicks = (
              await this.facilityRepo.getOrganizationFacilityActionables(
                facilityIds,
                "ENQUIRE_NOW",
                filteringObj,
                url
              )
            )?.length;
            const submitButtonClicks = (
              await this.facilityRepo.getOrganizationFacilityActionables(
                facilityIds,
                "SUBMIT",
                filteringObj,
                url
              )
            )?.length;
            const profileViews =
              (
                await this.utilityRepo.getOrgFacilityViewCount(
                  facilityIds,
                  ENTITY.FACILITY,
                  VIEWS_TYPE.VIEW,
                  filteringObj,
                  url
                )
              ).view_count || 0;

            return {
              url,
              call_now_clicks: callNowClicks || 0,
              enquire_now_clicks: enquireNowClicks || 0,
              submit_button_clicks: submitButtonClicks || 0,
              profile_views: parseInt(profileViews as string, 10) || 0,
              total_clicks:
                (callNowClicks ? callNowClicks : 0) +
                  (enquireNowClicks ? enquireNowClicks : 0) +
                  (submitButtonClicks ? submitButtonClicks : 0) +
                  parseInt(profileViews as string, 10) || 0,
              impressions:
                parseInt(
                  (
                    await this.utilityRepo.getOrgFacilityViewCount(
                      facilityIds,
                      ENTITY.FACILITY,
                      VIEWS_TYPE.IMPRESSION,
                      filteringObj,
                      url
                    )
                  ).view_count as string,
                  10
                ) || 0,
            };
          })
        );

        analytics.forEach((data) => {
          calls += data.call_now_clicks;
          enquiries += data.enquire_now_clicks + data.submit_button_clicks;
        });
        analytics = new PageDto(analytics, urlPageMetaDto);
      }

      if (facilityListedUrls.length === 0) {
        const pageMetaDto = new PageMetaDto({
          total: facilityListedUrls.length,
          pageOptionsDto,
        });
        analytics = new PageDto(facilityListedUrls, pageMetaDto);
      }

      facilityViewCount =
        (
          await this.utilityRepo.getOrgFacilityViewCount(
            facilityIds,
            ENTITY.FACILITY,
            VIEWS_TYPE.VIEW,
            filteringObj,
            null
          )
        ).view_count || 0;

      productPageFacilityViewCount =
        (
          await this.utilityRepo.getOrgFacilityViewCount(
            facilityIds,
            ENTITY.FACILITY,
            VIEWS_TYPE.VIEW,
            filteringObj,
            null,
            customUrls
          )
        ).view_count || 0;

      facilityImpressionCount =
        (
          await this.utilityRepo.getOrgFacilityViewCount(
            facilityIds,
            ENTITY.FACILITY,
            VIEWS_TYPE.IMPRESSION,
            filteringObj,
            null
          )
        ).view_count || 0;

      productPageFacilityImpressionCount =
        (
          await this.utilityRepo.getOrgFacilityViewCount(
            facilityIds,
            ENTITY.FACILITY,
            VIEWS_TYPE.IMPRESSION,
            filteringObj,
            null,
            customUrls
          )
        ).view_count || 0;

      facilityTotalClicks = (
        await this.facilityRepo.getOrganizationFacilityActionables(
          facilityIds,
          null,
          filteringObj,
          null
        )
      )?.length;

      productPageFacilityTotalClicks = (
        await this.facilityRepo.getOrganizationFacilityActionables(
          facilityIds,
          null,
          filteringObj,
          null,
          customUrls
        )
      )?.length;

      return {
        id: organization.id,
        full_name: `${organization.name}`.trim(),
        about: organization.about,
        total_clicks:
          facilityTotalClicks + parseInt(facilityViewCount as string, 10) || 0,
        product_page_total_clicks:
          productPageFacilityTotalClicks +
            parseInt(productPageFacilityViewCount as string, 10) || 0,
        profile_views: parseInt(facilityViewCount as string, 10) || 0,
        product_page_profile_views:
          parseInt(productPageFacilityViewCount as string, 10) || 0,
        impressions: parseInt(facilityImpressionCount as string, 10) || 0,
        product_page_impressions:
          parseInt(productPageFacilityImpressionCount as string, 10) || 0,
        calls: calls || 0,
        enquiries: enquiries || 0,
        url: analytics || [],
      };
    } catch (error: any) {
      throw error;
    }
  }
}
