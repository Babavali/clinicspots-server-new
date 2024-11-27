import { Router } from "express";
import { container } from "../loaders/container";

const router = Router();

const searchController = container.cradle.searchController;

router.get(
  "/", //@ts-ignore
  searchController.search
);

//@ts-ignore
router.get("/services", searchController.searchServices);

//@ts-ignore
router.get("/specialities", searchController.searchSpecialities);

//@ts-ignore
router.get("/locations", searchController.searchLocations);

//@ts-ignore
router.get("/find-exact-slug", searchController.searchExactSlug);

//@ts-ignore
router.get("/doctor/:id", searchController.searchDoctorById);

//@ts-ignore
router.get("/facility/:id", searchController.searchFacilityById);

//@ts-ignore
router.get("/questions", searchController.searchQuestions);

router.get(
  "/get-associated-facilities/:doctor_id",
  //@ts-ignore
  searchController.searchAssociatedFacilitiesByDoctorId
);

//@ts-ignore
router.get("/specializations", searchController.searchSpecializations);

//@ts-ignore
router.get("/city", searchController.searchCities);

// @ts-ignore
// router.get("/elastic-search", searchController.elasticSearch);

// //@ts-ignore
// router.post(
//   "/elastic-search",
//   //@ts-ignore
//   searchController.uploadDataElasticSearch
// );
export default router;
