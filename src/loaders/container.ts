import { createContainer, asClass, Resolver } from "awilix";
import ValidatePageTypeAndSlugs from "../middlewares/validatePageTypeAndSlugs.middleware";
import DoctorController from "../controllers/doctor.controller";
import DoctorRepository from "../repositories/doctor.repository";
import SlugRepository from "../repositories/slug.repository";
import HospitalController from "../controllers/hospital.controller";
import CategoryRepository from "../repositories/category.repository";
import FacilityService from "../services/facility.service";
import AreaRepository from "../repositories/area.respository";
import LeadRepository from "../repositories/lead.repository";
import BlogController from "../controllers/blog.controller";
import BlogService from "../services/blog.service";
import BlogRepository from "../repositories/blog.repository";
import PatientStoryController from "../controllers/patientStory.controller";
import PatientStoryService from "../services/patientStory.service";
import PatientStoryRepository from "../repositories/patientStory.repository";
import CostController from "../controllers/cost.controller";
import CostService from "../services/cost.service";
import CostRepository from "../repositories/cost.repository";
import CityRepository from "../repositories/city.repository";
import CountryRepository from "../repositories/country.repository";
import LocationRepository from "../repositories/location.repository";
import SpecializationRepository from "../repositories/specialization.repository";
import LeadController from "../controllers/lead.controller";
import LeadService from "../services/lead.service";
import EmailService from "../services/email.service";
import SearchService from "../services/search.service";
import SearchController from "../controllers/search.controller";
import ServiceRepository from "../repositories/service.repository";
import ClinicController from "../controllers/clinic.controller";
import FacilityController from "../controllers/facilityListing.controller";
import QuestionAnswerController from "../controllers/questionAnswer.controller";
import QuestionAnswerService from "../services/questionAnswer.service";
import QuestionAnswerRepository from "../repositories/questionAnswer.repository";
import EmployeeRepository from "../repositories/employee.repository";
import MessageBroker from "./messageBroker";
import FacilityRepository from "../repositories/facility.repository";
import DoctorService from "../services/doctor.service";
import StateRepository from "../repositories/state.repository";
import SearchRepository from "../repositories/search.repository";
import HomeRepository from "../repositories/home.repository";
import HomeService from "../services/home.service";
import HomeController from "../controllers/home.controller";
import PressReleaseController from "../controllers/pressRelease.controller";
import PressReleaseService from "../services/pressRelease.service";
import PressReleaseRepository from "../repositories/pressRelease.repository";
import UtilityRepository from "../repositories/utility.repository";
import UtilityService from "../services/utility.service";
import UtilityController from "../controllers/utility.controller";
import AuthController from "../controllers/auth.controller";
import AuthService from "../services/auth.service";
import MessageService from "../services/message.service";
import AnalyticsService from "../services/analytics.service";
import AnalyticsController from "../controllers/analytics.controller";
import ReviewController from "../controllers/review.controller";
import AuthRepository from "../repositories/auth.repository";
import internalLinkingService from "../services/internalLinking.service";
import InternalLinkingController from "../controllers/internalLinking.controller";
import UserRepository from "../repositories/user.repository";
import UserService from "../services/user.service";
import UserController from "../controllers/user.controller";
import ProfileEntitiesRepository from "../repositories/profileEntities.repository";

const registrations = {
  /**
   * Repositories
   */
  doctorRepo: asClass(DoctorRepository).classic().singleton(),
  slugRepo: asClass(SlugRepository).classic().singleton(),
  categoryRepo: asClass(CategoryRepository).classic().singleton(),
  facilityRepo: asClass(FacilityRepository).classic().singleton(),
  areaRepo: asClass(AreaRepository).classic().singleton(),
  locationRepo: asClass(LocationRepository).classic().singleton(),
  employeeRepo: asClass(EmployeeRepository).classic().singleton(),
  leadRepository: asClass(LeadRepository).classic().singleton(),
  blogRepo: asClass(BlogRepository).classic().singleton(),
  patientStoryRepository: asClass(PatientStoryRepository).classic().singleton(),
  costRepository: asClass(CostRepository).classic().singleton(),
  serviceRepository: asClass(ServiceRepository).classic().singleton(),
  searchRepository: asClass(SearchRepository).classic().singleton(),
  cityRepository: asClass(CityRepository).classic().singleton(),
  countryRepository: asClass(CountryRepository).classic().singleton(),
  specializationRepo: asClass(SpecializationRepository).classic().singleton(),
  quesAnsRepository: asClass(QuestionAnswerRepository).classic().singleton(),
  stateRepository: asClass(StateRepository).classic().singleton(),
  homeRepository: asClass(HomeRepository).classic().singleton(),
  pressReleaseRepository: asClass(PressReleaseRepository).classic().singleton(),
  utilityRepository: asClass(UtilityRepository).classic().singleton(),
  authRepo: asClass(AuthRepository).classic().singleton(),
  userRepo: asClass(UserRepository).classic().singleton(),
  profileEntitiesRepo: asClass(ProfileEntitiesRepository).classic().singleton(),
  utilityRepo: asClass(UtilityRepository).classic().singleton(),

  /**
   * Services
   */
  doctorService: asClass(DoctorService).classic().singleton(),
  quesAnsService: asClass(QuestionAnswerService).classic().singleton(),
  facilityService: asClass(FacilityService).classic().singleton(),
  blogService: asClass(BlogService).classic().singleton(),
  patientStoryService: asClass(PatientStoryService).classic().singleton(),
  costService: asClass(CostService).classic().singleton(),
  leadService: asClass(LeadService).classic().singleton(),
  emailService: asClass(EmailService).classic().singleton(),
  searchService: asClass(SearchService).classic().singleton(),
  homeService: asClass(HomeService).classic().singleton(),
  pressReleaseService: asClass(PressReleaseService).classic().singleton(),
  utilityService: asClass(UtilityService).classic().singleton(),
  authService: asClass(AuthService).classic().singleton(),
  messageService: asClass(MessageService).classic().singleton(),
  analyticsService: asClass(AnalyticsService).classic().singleton(),
  internalLinkingService: asClass(internalLinkingService).classic().singleton(),
  userService: asClass(UserService).classic().singleton(),

  /**
   * Controllers
   */
  doctorController: asClass(DoctorController).classic().singleton(),
  quesAnsController: asClass(QuestionAnswerController).classic().singleton(),
  hospitalController: asClass(HospitalController).classic().singleton(),
  clinicController: asClass(ClinicController).classic().singleton(),
  facilityController: asClass(FacilityController).classic().singleton(),
  blogController: asClass(BlogController).classic().singleton(),
  patientStoryController: asClass(PatientStoryController).classic().singleton(),
  costController: asClass(CostController).classic().singleton(),
  leadController: asClass(LeadController).classic().singleton(),
  searchController: asClass(SearchController).classic().singleton(),
  homeController: asClass(HomeController).classic().singleton(),
  pressReleaseController: asClass(PressReleaseController).classic().singleton(),
  utilityController: asClass(UtilityController).classic().singleton(),
  authController: asClass(AuthController).classic().singleton(),
  analyticsController: asClass(AnalyticsController).classic().singleton(),
  reviewController: asClass(ReviewController).classic().singleton(),
  internalLinkingController: asClass(InternalLinkingController)
    .classic()
    .singleton(),
  userController: asClass(UserController).classic().singleton(),

  /**
   * Helpers
   */
  validatePageTypeAndSlugs: asClass(ValidatePageTypeAndSlugs)
    .classic()
    .singleton(),

  /**
   * Exceptions
   */

  /**
   * Functions
   */
  // getImageUrl: asFunction(getImageUrl).classic().singleton(),

  /**
   * 3rd Party Services
   */
  messageBroker: asClass(MessageBroker).classic().singleton(),
};

/**
 * Extracts the type that will be resolved from a resolver.
 */
type ExtractResolverType<T> = T extends Resolver<infer X> ? X : null;
type Registration<K = typeof registrations> = {
  [T in keyof K]: ExtractResolverType<K[T]>;
};

export const container = createContainer<Registration>({
  // injectionMode: InjectionMode.CLASSIC,
});

export function registerContainer() {
  container.register(registrations);
}
