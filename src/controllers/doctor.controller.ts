import { Request, Response } from "express";
import { container } from "../loaders/container";
import {
  ResponseStatus,
  sendExceptionResponse,
  sendResponse,
} from "../utils/responses.util";
import { PageOptionsDto } from "../dtos";
import { CustomRequest, FilteringObj } from "../utils/type";
import attachFilter from "../utils/attachFilter.util";
import { validationRulesDoctorListing } from "../utils/validationRules";
class DoctorController {
  protected doctorService = container.cradle.doctorService;
  protected validatePageSlugs = container.cradle.validatePageTypeAndSlugs;
  protected areaRepo = container.cradle.areaRepo;

  constructor() {
    this.getListingPages = this.getListingPages.bind(this);
    this.getAreaDoctorIds = this.getAreaDoctorIds.bind(this);
    this.getDoctorBySlug = this.getDoctorBySlug.bind(this);
    this.listing = this.listing.bind(this);
    this.addReview = this.addReview.bind(this);
    this.getDoctorAnswers = this.getDoctorAnswers.bind(this);
    this.getReviews = this.getReviews.bind(this);
    this.getDoctorAnalytics = this.getDoctorAnalytics.bind(this);
    this.getDoctorLeads = this.getDoctorLeads.bind(this);
    this.getDoctorLeadDistribution = this.getDoctorLeadDistribution.bind(this);
    this.getReviewedBlogs = this.getReviewedBlogs.bind(this);
    this.getDoctorActivity = this.getDoctorActivity.bind(this);
    this.getBookAppointmentPage = this.getBookAppointmentPage.bind(this);
    this.getIframe = this.getIframe.bind(this);
    this.getDoctorByPhone = this.getDoctorByPhone.bind(this);
    this.getCustomDoctorDetails = this.getCustomDoctorDetails.bind(this);
    this.getDoctorByEmail = this.getDoctorByEmail.bind(this);
    this.getDoctorAnalyticsById = this.getDoctorAnalyticsById.bind(this);
    
  }

  async addReview(req: CustomRequest, res: Response) {
    try {
      const result = await this.doctorService.addReview(
        req.params.doctor_slug,
        req.body
      );

      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async getDoctorAnswers(req: CustomRequest, res: Response) {
    try {
      const result = await this.doctorService.getDoctorAnswers(
        req.page,
        req.xPublicUrl,
        req.params?.doctor_slug,
        req.device.type
      );

      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async listing(
    req: CustomRequest & {
      query: FilteringObj;
      device: any;
    },
    res: Response
  ) {
    try {
      if (res.headersSent) return;

      const filteringObj = attachFilter(req.query);
      const pageOptionsDto = new PageOptionsDto({
        page: parseInt(req.query?.page as string, 10) || 1,
        perPage: parseInt(req.query?.per_page as string, 10) || 15,
      });
      const { pageType, cityStateCountryId, specialization, service, area } =
        await this.validatePageSlugs.execute(
          req.originalUrl,
          req.params,
          validationRulesDoctorListing()
        );

      const specializationOrService = specialization || service;

      const result = await this.doctorService.getDoctorListing(
        {
          specializationOrService,
          countryOrCity: cityStateCountryId,
          area,
          pageType,
        },
        { customPage: req.page, xPublicUrl: req.xPublicUrl },
        pageOptionsDto,
        req.query?.lang_code as string,
        filteringObj,
        req.device.type,
        req.query.is_new,
        parseInt(req.query.docCount as string, 10)
      );

      // Check if this is a mock response (used for similar doctors)
      // Mock responses will have our custom json function
      if (res.json && typeof res.json === 'function' && res.json.toString().includes('similarDoctors')) {
        return res.json({ success: true, data: result });
      }

      // This is a real response, use sendResponse
      if (res.headersSent) return;
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      // Check if this is a mock response
      if (res.json && typeof res.json === 'function' && res.json.toString().includes('similarDoctors')) {
        return res.json({ success: false, data: err.message });
      }

      // This is a real response, use sendExceptionResponse
      if (res.headersSent) return;
      return sendExceptionResponse(req, res, err);
    }
  }
  async getDoctorByPhone(req: Request, res: Response) {
    try {
      const { phone } = req.query;
      if (!phone) {
        return sendResponse(res, { success: false, data: { message: "Phone number is required" } }, { statusCode: ResponseStatus.BAD_REQUEST });
      }

      const doctor = await this.doctorService.getDoctorByPhoneNumber(phone as string);

      if (doctor) {
        return sendResponse(res, { success: true, data: doctor }, { statusCode: ResponseStatus.OK });
      } else {
        return sendResponse(res, { success: false, data: { message: "Doctor not found for this Mobile Nummber" } }, { statusCode: ResponseStatus.NOT_FOUND });
      }
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
}

async getDoctorByEmail(req: Request, res: Response) {
  try {
      const { email } = req.query;
      if (!email) {
          return sendResponse(res, { success: false, data: { message: "Email is required" } }, { statusCode: ResponseStatus.BAD_REQUEST });
      }

      const doctor = await this.doctorService.getDoctorByEmail(email as string);

      if (doctor) {
          return sendResponse(res, { success: true, data: doctor }, { statusCode: ResponseStatus.OK });
      } else {
          return sendResponse(res, { success: false, data: { message: "Doctor not found for this Email" } }, { statusCode: ResponseStatus.NOT_FOUND });
      }
  } catch (err: any) {
      return sendExceptionResponse(req, res, err);
  }
}

async getDoctorSlugs(req: Request, res: Response) {
  try {
    const doctorId = parseInt(req.params.doctor_id, 10);
    if (isNaN(doctorId)) {
      return sendResponse(res, { success: false, data: "Invalid Doctor ID" }, { statusCode: 400 });
    }

    const doctorSlugs = await this.doctorService.fetchSlugsForDoctor(doctorId);

    return sendResponse(res, { success: true, data: doctorSlugs }, { statusCode: 200 });
  } catch (error) {
    return sendExceptionResponse(req, res, error as Error);
  }
}

  async getDoctorBySlug(req: CustomRequest, res: Response) {
    try {
        if (res.headersSent) return;

        const doctorDetails = await this.doctorService.getDoctorBySlug(
            req.page,
            req.xPublicUrl,
            req?.params?.doctor_slug,
            req.device.type,
            req.query.lang_code as string,
            10,
            req.previousURL,
            4
        );

        if (!doctorDetails || !doctorDetails.doctor) {
            if (res.headersSent) return;
            return sendResponse(res, { success: false, data: "Doctor not found" }, { statusCode: 404 });
        }

        // Try to get area from facility first, then fall back to doctor's city
        const doctorArea = doctorDetails?.facilities?.[0]?.city?.name || doctorDetails?.doctor?.city?.name;
        
        const doctorSpecialization =
            doctorDetails?.doctor?.specializations?.[0]?.slug ||
            doctorDetails?.doctor?.specializations?.[0]?.name;

        let similarDoctors = [];
        if (doctorArea && doctorSpecialization) {
            // Create a new request object for similar doctors
            const similarDoctorsReq = {
                ...req,
                query: {
                    ...req.query,
                    area: doctorArea,
                    specialization: doctorSpecialization,
                    pageType: "area",
                    page: 1,
                    per_page: 10,
                },
                params: {
                    specialization_or_service: doctorSpecialization,
                    country_or_city: doctorArea,
                },
                originalUrl: `/api/site/doctors/${doctorSpecialization}/${doctorArea}`,
            };

            // Create a new response object that captures the data
            const similarDoctorsRes = {
                json: (data: any) => {
                    if (data?.success && data?.data) {
                        similarDoctors = data.data.doctors || [];
                    }
                    return similarDoctorsRes;
                },
                status: () => similarDoctorsRes,
                headersSent: false,
                isMockResponse: true
            } as unknown as Response;

            // Call the listing method with the new request/response objects
            await this.listing(similarDoctorsReq as unknown as CustomRequest, similarDoctorsRes);
        }

        const response = {
            ...doctorDetails,
            doctor: doctorDetails.doctor,
            similarDoctors: similarDoctors,
        };

        if (res.headersSent) return;
        return sendResponse(res, { success: true, data: response }, { statusCode: ResponseStatus.OK });
    } catch (err: any) {
        if (res.headersSent) return;
        return sendExceptionResponse(req, res, err);
    }
}

  async getReviews(req: CustomRequest, res: Response) {
    try {
      const result = await this.doctorService.getDoctorBySlug(
        req.page,
        req.xPublicUrl,
        req?.params?.doctor_slug,
        req.device.type,
        req.query.lang_code as string,
        undefined,
        undefined,
        4
      );

      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async getDoctorAnalytics(
    req: Request & {
      query: FilteringObj;
    },
    res: Response
  ) {
    try {
      const filteringObj = attachFilter(req.query);
      const pageOptionsDto = new PageOptionsDto({
        page: parseInt(req.query?.page as string, 10) || 1,
        perPage: parseInt(req.query?.per_page as string, 10) || 5,
      });
      const result = await this.doctorService.getDoctorAnalytics(
        req.params.key,
        filteringObj,
        pageOptionsDto
      );

      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async getDoctorAnalyticsById(
    req: Request & {
      query: FilteringObj;
    },
    res: Response
  ) {
    try {
      const filteringObj = attachFilter(req.query);
      const pageOptionsDto = new PageOptionsDto({
        page: parseInt(req.query?.page as string, 10) || 1,
        perPage: parseInt(req.query?.per_page as string, 10) || 5,
      });
      const result = await this.doctorService.getDoctorAnalyticsById(
        parseInt(req.params.id, 10),
        filteringObj,
        pageOptionsDto
      );

      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async getDoctorLeadDistribution(
    req: Request & {
      query: FilteringObj;
    },
    res: Response
  ) {
    try {
      const filteringObj = attachFilter(req.query);
      const pageOptionsDto = new PageOptionsDto({
        page: parseInt(req.query?.page as string, 10) || 1,
        perPage: parseInt(req.query?.per_page as string, 10) || 5,
      });
      const result = await this.doctorService.getDoctorLeadDistribution(
        req?.params?.key,
        filteringObj,
        pageOptionsDto
      );

      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async getDoctorLeads(
    req: Request & {
      query: {
        url: string;
      };
    },
    res: Response
  ) {
    try {
      const result = await this.doctorService.getDoctorLeads(
        [req.query.url],
        undefined
      );
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async getReviewedBlogs(req: CustomRequest, res: Response) {
    try {
      const result = await this.doctorService.getDoctorBySlug(
        req.page,
        req.xPublicUrl,
        req?.params?.doctor_slug,
        req.device.type,
        req.query.lang_code as string,
        4,
        undefined,
        undefined
      );

      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async getDoctorActivity(req: Request, res: Response) {
    try {
      const filteringObj = attachFilter(req.body.filteringObj);
      const result = await this.doctorService.getDoctorActivity(
        req.body,
        filteringObj
      );

      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async getBookAppointmentPage(req: CustomRequest, res: Response) {
    try {
      const filteringObj = attachFilter(req.query);
      const pageOptionsDto = new PageOptionsDto({
        page: parseInt(req.query?.page as string, 10) || 1,
        perPage: parseInt(req.query?.per_page as string, 10) || 10,
      });
      const result = await this.doctorService.getBookAppointmentPage(
        filteringObj,
        pageOptionsDto
      );
      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  async getIframe(req: Request, res: Response) {
    try {
      const result = await this.doctorService.getIframe(req.params.key);

      return sendResponse(
        res,
        { success: true, data: result },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      return sendExceptionResponse(req, res, err);
    }
  }

  /**
   * ---------------------------
   * For Mobile App ------------
   * ---------------------------
   */

  async getAreaDoctorIds(req: Request, res: Response) {
    const doctorIds = await this.doctorService.getAreaDoctorIds(
      parseInt(req?.query?.areaId as string, 10),
      parseInt(req?.query?.serviceId as string, 10),
      parseInt(req?.query?.doctorId as string, 10)
    );
    res.status(200).json(doctorIds);
  }

  async getListingPages(req: Request, res: Response) {
    const doctorIds = await this.doctorService.getListingPages(
      parseInt(req?.query?.doctorId as string, 10)
    );
    res.status(200).json(doctorIds);
  }

  public async getCustomDoctorDetails(req: Request, res: Response) {
    try {
      const { id } = req.params;

      if (!id) {
        return sendResponse(
          res,
          { success: false, data: { message: "Doctor ID is required" } },
          { statusCode: ResponseStatus.BAD_REQUEST }
        );
      }

      // Fetch the doctor details by ID
      const doctorDetails = await this.doctorService.getCustomDoctorDetailsById(parseInt(id, 10));

      if (!doctorDetails || !doctorDetails.doctor) {
        return sendResponse(
          res,
          { success: false, data: { message: "Doctor not found" } },
          { statusCode: ResponseStatus.NOT_FOUND }
        );
      }

      // Return final response
      return sendResponse(
        res,
        { success: true, data: doctorDetails },
        { statusCode: ResponseStatus.OK }
      );
    } catch (err: any) {
      console.error("Error in getCustomDoctorDetails:", err);
      return sendExceptionResponse(req, res, err);
    }
  }
  
}

export default DoctorController;
