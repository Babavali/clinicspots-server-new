import _ from "lodash";
import { container } from "../loaders/container";
import {
  DOCTOR_LISTING_TYPE,
  FACILITY_LISTING_TYPE,
} from "../utils/listingType.util";
import { GetSlugEntity } from "../types/GetEntity.type";
import {
  validationRulesDoctorListing,
  validationRulesFacilityListing,
} from "../utils/validationRules";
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

  async getDoctorAnalytics(
    doctorKey: string,
    filteringObj: FilteringObj,
    pageOptionsDto: PageOptionsDto
  ) {
    try {
      const doctor = await this.doctorRepo.getDoctorByUUIDKey(doctorKey);

      const doctorListedUrls = await this.doctorRepo.getDoctorListedUrls(
        doctor.doctor_id
      );

      let calls = 0;
      let enquiries = 0;
      let leads: any;
      let specializations: any;
      let facilities: any;
      let doctorImpressionCount: any;
      let doctorViewCount: any;
      let doctorTotalClicks: any;
      let analytics: any;
      let profileViews: any;
      let submitButtonClicks: any;
      let enquireNowClicks: any;
      let callNowClicks: any;

      if (doctorListedUrls?.url && doctorListedUrls?.url?.length > 0) {
        analytics = await Promise.all(
          doctorListedUrls?.url?.map(async (url) => {
            callNowClicks = (
              await this.doctorRepo.getDoctorActionables(
                doctor.doctor_id,
                "CALL_NOW",
                filteringObj,
                url
              )
            )?.length;

            enquireNowClicks = (
              await this.doctorRepo.getDoctorActionables(
                doctor.doctor_id,
                "ENQUIRE_NOW",
                filteringObj,
                url
              )
            )?.length;

            submitButtonClicks = (
              await this.doctorRepo.getDoctorActionables(
                doctor.doctor_id,
                "SUBMIT",
                filteringObj,
                url
              )
            )?.length;

            profileViews =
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

        const doctorUrls = analytics.map((url) => {
          return url.url;
        });

        leads = await this.getDoctorLeads(doctorUrls, filteringObj, doctor);
        leads.sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
        const pageMetaDto = new PageMetaDto({
          total: leads.length,
          pageOptionsDto,
        });
        leads = leads.slice(
          pageOptionsDto.skip,
          pageOptionsDto.skip + pageOptionsDto.perPage
        );
        leads = new PageDto(leads, pageMetaDto);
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

      doctorTotalClicks = (
        await this.doctorRepo.getDoctorActionables(
          doctor.doctor_id,
          null,
          filteringObj,
          null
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
              url: getImageUrl(doctor.media, "doctor_profile_mobile"),
              alt_text: `${doctor.doctor_first_name}'s logo`,
            }
          : {},
        city_name: doctor.city_name,
        specializations:
          specializations?.filter((value) => value !== null) || [],
        total_clicks:
          doctorTotalClicks + parseInt(doctorViewCount as string, 10) || 0,
        profile_views: parseInt(doctorViewCount as string, 10) || 0,
        impressions: parseInt(doctorImpressionCount as string, 10) || 0,
        calls: calls || 0,
        enquiries: enquiries || 0,
        url: analytics || [],
        facilities: facilities || [],
        leads: leads || [],
        leads_count: leads?.length,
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

      const facilityListedUrls = await this.facilityRepo.getFacilityListedUrls(
        facility.facility_id
      );

      let calls = 0;
      let enquiries = 0;
      let leads: any;
      let specializations: any;
      let facilities: any;
      let facilityImpressionCount: any;
      let facilityViewCount: any;
      let facilityTotalClicks: any;
      let analytics: any;
      let profileViews: any;
      let submitButtonClicks: any;
      let enquireNowClicks: any;
      let callNowClicks: any;
      if (facilityListedUrls?.url && facilityListedUrls?.url?.length > 0) {
        analytics = await Promise.all(
          facilityListedUrls?.url?.map(async (url) => {
            callNowClicks = (
              await this.facilityRepo.getFacilityActionables(
                facility.facility_id,
                "CALL_NOW",
                filteringObj,
                url
              )
            )?.length;
            enquireNowClicks = (
              await this.facilityRepo.getFacilityActionables(
                facility.facility_id,
                "ENQUIRE_NOW",
                filteringObj,
                url
              )
            )?.length;
            submitButtonClicks = (
              await this.facilityRepo.getFacilityActionables(
                facility.facility_id,
                "SUBMIT",
                filteringObj,
                url
              )
            )?.length;
            profileViews =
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
        const listedUrls = analytics.map((url) => {
          return url.url;
        });
        leads = await this.getFacilityLeads(listedUrls, filteringObj, facility);
        leads.sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
        const pageMetaDto = new PageMetaDto({
          total: leads.length,
          pageOptionsDto,
        });
        leads = leads.slice(
          pageOptionsDto.skip,
          pageOptionsDto.skip + pageOptionsDto.perPage
        );
        leads = new PageDto(leads, pageMetaDto);
      }
      facilityViewCount =
        (
          await this.utilityRepo.getViewCount(
            facility.facility_id,
            ENTITY.DOCTOR,
            VIEWS_TYPE.VIEW,
            filteringObj,
            null
          )
        ).view_count || 0;
      facilityImpressionCount =
        (
          await this.utilityRepo.getViewCount(
            facility.facility_id,
            ENTITY.DOCTOR,
            VIEWS_TYPE.IMPRESSION,
            filteringObj,
            null
          )
        ).view_count || 0;
      facilityTotalClicks = (
        await this.doctorRepo.getDoctorActionables(
          facility.facility_id,
          null,
          filteringObj,
          null
        )
      )?.length;
      // facilities = await Promise.all(
      //   doctor.facilities.map(async (facility) => {
      //     const facilityViewCount =
      //       (
      //         await this.utilityRepo.getViewCount(
      //           facility.id,
      //           ENTITY.FACILITY,
      //           VIEWS_TYPE.VIEW,
      //           filteringObj,
      //           null
      //         )
      //       ).view_count || 0;
      //     const facilityImpressionCount =
      //       (
      //         await this.utilityRepo.getViewCount(
      //           facility.id,
      //           ENTITY.FACILITY,
      //           VIEWS_TYPE.IMPRESSION,
      //           filteringObj,
      //           null
      //         )
      //       ).view_count || 0;
      //     const callNowClicks =
      //       (
      //         await this.facilityRepo.getFacilityActionables(
      //           facility.id,
      //           "CALL_NOW",
      //           filteringObj
      //         )
      //       )?.length || 0;
      //     const enquireNowClicks =
      //       (
      //         await this.facilityRepo.getFacilityActionables(
      //           facility.id,
      //           "ENQUIRE_NOW",
      //           filteringObj
      //         )
      //       )?.length || 0;
      //     const submitButtonClicks =
      //       (
      //         await this.facilityRepo.getFacilityActionables(
      //           facility.id,
      //           "SUBMIT",
      //           filteringObj
      //         )
      //       )?.length || 0;
      //     return {
      //       ...facility,
      //       total_clicks:
      //         parseInt(facilityViewCount as string, 10) +
      //           callNowClicks +
      //           enquireNowClicks +
      //           submitButtonClicks || 0,
      //       profile_views: parseInt(facilityViewCount as string, 10) || 0,
      //       impressions: parseInt(facilityImpressionCount as string, 10) || 0,
      //       calls: callNowClicks || 0,
      //       enquiries: enquireNowClicks + submitButtonClicks || 0,
      //     };
      //   })
      // );
      const doctorSpecializations =
        await this.doctorRepo.getDoctorSpecializations(facility.facility_id);
      specializations = doctorSpecializations.map((specialization) => {
        return specialization?.name;
      });

      return {
        id: facility.facility_id,
        full_name: `${facility.facility_name}`.trim(),
        display_picture: facility?.media
          ? {
              url: getImageUrl(facility.media, "doctor_profile_mobile"),
              alt_text: `${facility.doctor_first_name}'s logo`,
            }
          : {},
        city_name: facility.city_name,
        specializations:
          specializations?.filter((value) => value !== null) || [],
        total_clicks:
          facilityTotalClicks + parseInt(facilityViewCount as string, 10) || 0,
        profile_views: parseInt(facilityViewCount as string, 10) || 0,
        impressions: parseInt(facilityImpressionCount as string, 10) || 0,
        calls: calls || 0,
        enquiries: enquiries || 0,
        url: analytics || [],
        facilities: facilities || [],
        leads: leads || [],
        leads_count: leads?.length,
      };
    } catch (error: any) {
      throw error;
    }
  }

  async getFacilityLeads(
    urls: string[],
    filteringObj?: FilteringObj,
    facilityObj?
  ) {
    try {
      const leads: any = [];
      let newUrls: string[] = [];
      let categoryIds: (number | undefined)[] = [];
      let isAreaPage: number = 0;
      urls = urls.filter((url) => {
        return url.indexOf("-redirected") === -1;
      });
      // Remove route /hospital
      urls = urls.filter((path) => path !== "/hospital");
      newUrls.push(`/${facilityObj?.slug}`);

      for (const url of urls) {
        newUrls.push(url);
        //Reduce the url into objects containing slug objects
        const segments: string[] = url.replace(/^\/|\/$/g, "").split("/");
        let slug: GetSlugEntity[] = [];
        for (const segment of segments) {
          slug.push(await this.slugRepo.getEntityBySlug(segment));
        }
        let parseUrl = slug;
        parseUrl = parseUrl.filter((item) => item !== null);

        // Make params object from the url
        const resultObject = parseUrl?.reduce((result: any, item: any) => {
          if (
            item?.sluggable_type === _.startCase(ENTITY.CATEGORY.toLowerCase())
          ) {
            result.category = item.slug;
          } else if (
            item.sluggable_type === _.startCase(ENTITY.CITY.toLowerCase()) ||
            item.sluggable_type === _.startCase(ENTITY.COUNTRY.toLowerCase()) ||
            item.sluggable_type === _.startCase(ENTITY.STATE.toLowerCase())
          ) {
            result.cityStateCountryId = item.slug;
          } else if (
            item.sluggable_type === _.startCase(ENTITY.AREA.toLowerCase())
          ) {
            result.area = item.slug;
          }
          return result;
        }, {});

        const { pageType, category } = await this.validatePageSlugs.execute(
          url,
          resultObject,
          validationRulesFacilityListing()
        );

        let categories: {
          id: number;
          slug: string;
          name: string;
        }[] = [];
        categories.push(
          //@ts-ignore
          await this.categoryRepo.getParentCategoryByCategoryId(category?.id),
          ...(await this.categoryRepo.getChildCategories(category?.id))
        );

        categories = categories.filter((item) => item !== null);

        categoryIds = categories.map((category) => {
          return category?.id;
        });

        //* If area page then append nearby areas to the urls to find the leads
        if (
          [
            FACILITY_LISTING_TYPE.CLINIC_AREA_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_AREA_LISTING.valueOf(),
          ].includes(pageType)
        ) {
          isAreaPage = 1;
          const areaSlugObject = parseUrl?.find(
            (segment) => segment?.sluggable_type === "Area"
          );

          const nearByAreas = await this.areaRepo.getNearByAreas(
            areaSlugObject?.sluggable_id
          );

          // // Function to construct a URL from the given segments
          const constructNearbyAreaUrls = (
            segments: Array<{ sluggable_type: string; slug: string }>
          ): string => {
            return `/${segments.map((segment) => segment.slug).join("/")}`;
          };

          // Create new URLs with nearby area slugs
          const nearByAreaUrls = nearByAreas.map((areaObject) => {
            const Areas = [
              //@ts-ignore
              ...parseUrl?.filter(
                (segment) => segment?.sluggable_type !== "Area"
              ),
              areaObject,
            ];
            //@ts-ignore
            return constructNearbyAreaUrls(Areas);
          });

          newUrls.push(...nearByAreaUrls);

          // const constructOnlyCityAndAreaUrl = (
          //   segments: GetSlugEntity[] | undefined
          // ): string => {
          //   // Filter out segments other than City and Area
          //   const citySegment = segments?.find(
          //     (segment) => segment?.sluggable_type === "City"
          //   );
          //   const areaSegment = segments?.find(
          //     (segment) => segment?.sluggable_type === "Area"
          //   );

          //   // Ensure both City and Area segments are present
          //   return citySegment && areaSegment
          //     ? `/${citySegment.slug}/${areaSegment.slug}`
          //     : "";
          // };
          // const constructNearbyAreaUrl = (parentUrl, areaObject) => {
          //   return `/${parentUrl}/${areaObject?.slug}`;
          // };

          // const cityAndNearByAreaUrls = nearByAreas.map((areaObject) =>
          //   constructNearbyAreaUrl(
          //     parseUrl?.find((url) => {
          //       return url?.sluggable_type === "City";
          //     })?.slug,
          //     areaObject
          //   )
          // );

          // if (categoryIds.length > 0) {
          //   const categoryIdsAndAreaOrCityUrlLeads =
          //     await this.leadRepo.getLeadsByUrlAndCategoryIds(
          //       [
          //         ...cityAndNearByAreaUrls,
          //         constructOnlyCityAndAreaUrl(parseUrl),
          //       ],
          //       categoryIds,
          //       filteringObj
          //     );
          //   //@ts-ignore
          //   leads.push(...categoryIdsAndAreaOrCityUrlLeads);
          // }
        } else if (
          [
            FACILITY_LISTING_TYPE.CLINIC_CITY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_CATEGORY_CITY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_CITY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_CITY_LISTING.valueOf(),
          ].includes(pageType)
        ) {
          if (categoryIds.length > 0) {
            // const cityUrl = `/${
            //   parseUrl?.filter((url) => {
            //     return url?.sluggable_type === "City";
            //   })[0]?.slug
            // }`;

            // const categoryIdsAndAreaOrCityUrlLeads =
            //   await this.leadRepo.getLeadsByUrlAndCategoryIds(
            //     [cityUrl],
            //     categoryIds,
            //     filteringObj
            //   );
            // //@ts-ignore
            // leads.push(...categoryIdsAndAreaOrCityUrlLeads);

            const citySegment = parseUrl?.find(
              (segment) => segment?.sluggable_type === "City"
            );

            const hospitalListingUrls = categories.map((category) => {
              return `/${category?.slug}/${citySegment?.slug}`;
            });

            newUrls.push(...hospitalListingUrls);
          }
        } else if (
          [
            FACILITY_LISTING_TYPE.CLINIC_COUNTRY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.CLINIC_CATEGORY_COUNTRY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_COUNTRY_LISTING.valueOf(),
            FACILITY_LISTING_TYPE.HOSPITAL_CATEGORY_COUNTRY_LISTING.valueOf(),
          ].includes(pageType)
        ) {
          if (categoryIds.length > 0) {
            const countrySegment = parseUrl?.find(
              (segment) => segment?.sluggable_type === "Country"
            );

            const hospitalListingUrls = categories.map((category) => {
              return `/${category?.slug}/${countrySegment?.slug}`;
            });

            newUrls.push(
              ...hospitalListingUrls,
              `/hospitals/${countrySegment?.slug}`
            );
          }
        }
      }

      newUrls = [...new Set(newUrls)];

      const urlLeads: any = await this.leadRepo.getLeadsByUrls(
        newUrls,
        isAreaPage,
        filteringObj
      );
      leads.push(...urlLeads);

      const uniqueLeadsSet = new Set(leads.map((entry) => entry.id));

      return Array.from(uniqueLeadsSet).map((id) =>
        leads.find((lead: { id: number }) => lead.id === id)
      );
    } catch (err: any) {
      throw err;
    }
  }

  async getDoctorLeads(
    urls: string[],
    filteringObj?: FilteringObj,
    doctorObj?
  ) {
    try {
      const leads: any = [];
      let newUrls: string[] = [];
      let categoryIds: (number | undefined)[] = [];
      let isAreaPage: number = 0;
      urls = urls.filter((url) => {
        return url.indexOf("-redirected") === -1;
      });
      newUrls.push(`/${doctorObj?.slug}`);

      for (const url of urls) {
        newUrls.push(url);
        //Reduce the url into objects containing slug objects
        const segments: string[] = url.replace(/^\/|\/$/g, "").split("/");
        let slug: GetSlugEntity[] = [];
        for (const segment of segments) {
          slug.push(await this.slugRepo.getEntityBySlug(segment));
        }
        let parseUrl = slug;
        parseUrl = parseUrl.filter((item) => item !== null);

        // Make params object from the url
        const resultObject = parseUrl?.reduce((result: any, item: any) => {
          if (
            item?.sluggable_type ===
              _.startCase(ENTITY.SPECIALIZATION.toLowerCase()) ||
            item?.sluggable_type === _.startCase(ENTITY.SERVICE.toLowerCase())
          ) {
            result.specialization_or_service = item.slug;
          } else if (
            item.sluggable_type === _.startCase(ENTITY.CITY.toLowerCase()) ||
            item.sluggable_type === _.startCase(ENTITY.COUNTRY.toLowerCase())
          ) {
            result.country_or_city = item.slug;
          } else if (
            item.sluggable_type === _.startCase(ENTITY.AREA.toLowerCase())
          ) {
            result.area = item.slug;
          }
          return result;
        }, {});

        const { pageType, specialization, service } =
          await this.validatePageSlugs.execute(
            url,
            resultObject,
            validationRulesDoctorListing()
          );

        const categories = specialization
          ? await this.specializationRepo.getCategoriesBySpecializationId(
              specialization?.sluggable_id
            )
          : await this.serviceRepo.getCategoriesByServiceId(
              service?.sluggable_id
            );

        if (categories.length > 0) {
          const hospitalListingUrls = categories.map((category) => {
            return `/hospitals/${category?.slug}/${doctorObj?.city_slug}`;
          });

          newUrls.push(...hospitalListingUrls);
        }

        categoryIds = categories.map((category) => {
          return category?.id;
        });

        //* If area page then append nearby areas to the urls to find the leads
        if (
          [
            DOCTOR_LISTING_TYPE.SERVICE_AREA.valueOf(),
            DOCTOR_LISTING_TYPE.SPECIALIZATION_AREA.valueOf(),
          ].includes(pageType)
        ) {
          isAreaPage = 1;
          const areaSlugObject = parseUrl?.find(
            (segment) => segment?.sluggable_type === "Area"
          );

          const nearByAreas = await this.areaRepo.getNearByAreas(
            areaSlugObject?.sluggable_id
          );
          if (nearByAreas && nearByAreas?.length > 0) {
            // // Function to construct a URL from the given segments
            const constructNearbyAreaUrls = (
              segments: Array<{ sluggable_type: string; slug: string }>
            ): string => {
              return `/${segments.map((segment) => segment.slug).join("/")}`;
            };
            // Create new URLs with nearby area slugs
            const nearByAreaUrls = nearByAreas.map((areaObject) => {
              const Areas = [
                //@ts-ignore
                ...parseUrl?.filter(
                  (segment) => segment?.sluggable_type !== "Area"
                ),
                areaObject,
              ];
              //@ts-ignore
              return constructNearbyAreaUrls(Areas);
            });
            newUrls.push(...nearByAreaUrls);
            const constructOnlyCityAndAreaUrl = (
              segments: GetSlugEntity[] | undefined
            ): string => {
              // Filter out segments other than City and Area
              const citySegment = segments?.find(
                (segment) => segment?.sluggable_type === "City"
              );
              const areaSegment = segments?.find(
                (segment) => segment?.sluggable_type === "Area"
              );
              // Ensure both City and Area segments are present
              return citySegment && areaSegment
                ? `/${citySegment.slug}/${areaSegment.slug}`
                : "";
            };
            const constructNearbyAreaUrl = (parentUrl, areaObject) => {
              return `/${parentUrl}/${areaObject?.slug}`;
            };
            const cityAndNearByAreaUrls = nearByAreas.map((areaObject) =>
              constructNearbyAreaUrl(
                parseUrl?.find((url) => {
                  return url?.sluggable_type === "City";
                })?.slug,
                areaObject
              )
            );
            if (categoryIds.length > 0) {
              const categoryIdsAndAreaOrCityUrlLeads =
                await this.leadRepo.getLeadsByUrlAndCategoryIds(
                  [
                    ...cityAndNearByAreaUrls,
                    constructOnlyCityAndAreaUrl(parseUrl),
                  ],
                  categoryIds,
                  filteringObj
                );
              //@ts-ignore
              leads.push(...categoryIdsAndAreaOrCityUrlLeads);
            }
          }
        } else if (
          [
            DOCTOR_LISTING_TYPE.SERVICE_CITY.valueOf(),
            DOCTOR_LISTING_TYPE.SPECIALIZATION_CITY.valueOf(),
          ].includes(pageType)
        ) {
          if (categoryIds.length > 0) {
            const cityUrl = `/${
              parseUrl?.filter((url) => {
                return url?.sluggable_type === "City";
              })[0]?.slug
            }`;
            const categoryIdsAndAreaOrCityUrlLeads =
              await this.leadRepo.getLeadsByUrlAndCategoryIds(
                [cityUrl],
                categoryIds,
                filteringObj
              );
            //@ts-ignore
            leads.push(...categoryIdsAndAreaOrCityUrlLeads);
          }
        } else if (
          [
            DOCTOR_LISTING_TYPE.SERVICE_COUNTRY.valueOf(),
            DOCTOR_LISTING_TYPE.SPECIALIZATION_COUNTRY.valueOf(),
          ].includes(pageType)
        ) {
          if (categoryIds.length > 0) {
            const topCities = [`/${doctorObj?.city_slug}`] || [];
            const categoryIdsAndAreaOrCityUrlLeads =
              await this.leadRepo.getLeadsByUrlAndCategoryIds(
                topCities,
                categoryIds,
                filteringObj
              );
            //@ts-ignore
            leads.push(...categoryIdsAndAreaOrCityUrlLeads);
          }
        }
      }

      newUrls = [...new Set(newUrls)];
      newUrls.push(`/${doctorObj?.slug}`);

      const urlLeads: any = await this.leadRepo.getLeadsByUrls(
        newUrls,
        isAreaPage,
        filteringObj
      );
      leads.push(...urlLeads);
      const uniqueLeadsSet = new Set(leads.map((entry) => entry.id));

      return Array.from(uniqueLeadsSet).map((id) =>
        leads.find((lead: { id: number }) => lead.id === id)
      );
    } catch (err: any) {
      throw err;
    }
  }
}
