import _ from "lodash";

export async function getBreadcrumbs(
  pageType: string,
  category,
  city_state_country,
  categorySlug
) {
  let listingType = pageType;
  let breadcrumbs = {};
  breadcrumbs["Home"] = "/";
  if (listingType === "hospital_india") {
    breadcrumbs["Hospitals"] = "/hospitals";
  }
  // console.log(breadcrumbs);

  if (listingType === "clinic_india") {
    breadcrumbs["Clinics"] = "/clinics";
  }
  // console.log(await this.slugRepo.getSlugByCategory(category));

  //   console.log(categorySlug, "slug");
  let categoryName = "";
  if (category?.category_name) {
    categoryName = _.toLower(category?.category_name);
  }
  categorySlug = _.toLower(categorySlug);

  if (["hospital_country_listing"].includes(listingType)) {
    breadcrumbs[
      _.capitalize(city_state_country.slug)
    ] = `/hospitals/${categorySlug?.["slug"]}`;
  }
  // breadcrumbs["Hospitals"] = "/hospitals";
  // breadcrumbs[
  //   _.capitalize(categoryName)
  // ] = `/hospitals/${categorySlug?.["slug"]}`;

  //   console.log(breadcrumbs);
  //TODO(check country code for turkey)
  if (
    ["hospital_category_country_listing"].includes(listingType) &&
    _.capitalize(city_state_country.slug) === "Turkey"
  ) {
    // $categoryModel = $this->slugs[0]->sluggable->load('parent.slug');
    // let a = "Hospitals in "[city_state_country];
    breadcrumbs[
      "Hospitals in " + _.capitalize(city_state_country.slug)
    ] = `/hospitals/${city_state_country.slug}`;
    // breadcrumbs['Hospitals' . ' in ' . $this->slugs[1]->sluggable->name] = '/hospitals/' . $this->slugs[1]->slug;
    //TODO(check for category in turkey)
    // console.log(category);

    if (category?.category_parent_id && category?.category_name) {
      breadcrumbs[
        _.capitalize(categoryName)
      ] = `/hospitals/${categoryName}/${city_state_country.slug}`;
      // $breadcrumbs[$categoryModel->parent->name] = '/hospitals/' . $categoryModel->parent->slug->slug . '/' . $this->slugs[1]->slug;
    }
    breadcrumbs[
      _.capitalize(categoryName)
    ] = `/hospitals/${categoryName}/${city_state_country.slug}`;
    // console.log(breadcrumbs);

    // $breadcrumbs[$categoryModel->name] = '/hospitals/' . $this->slugs[0]->slug . '/' . $this->slugs[1]->slug;
  }
  if (
    [
      "hospital_state_listing",
      "hospital_city_listing",
      "hospital_area_listing",
    ].includes(listingType)
  ) {
    breadcrumbs[
      "Hospitals in " + _.capitalize(city_state_country.slug)
    ] = `/hospitals/${city_state_country.slug}`;
    if (city_state_country && category?.category_name) {
      breadcrumbs[
        _.capitalize(city_state_country.slug)
      ] = `/hospitals/${categoryName}/${city_state_country.slug}`;
    }
  }
  if (
    [
      "clinic_state_listing",
      "clinic_city_listing",
      "clinic_area_listing",
    ].includes(listingType)
  ) {
    breadcrumbs["Clinics"] = "/clinics";
    breadcrumbs[
      "Clinics in " + _.capitalize(city_state_country.slug)
    ] = `/clinics/${city_state_country.slug}`;
    if (city_state_country && category?.category_name) {
      breadcrumbs[
        _.capitalize(city_state_country.slug)
      ] = `/clinics/${categoryName}/${city_state_country.slug}`;
    }
  }
  if (listingType === "hospital_category_india_listing") {
    // categoryModel = $this->slugs[0]->sluggable->load('parent.slug');
    breadcrumbs["Hospitals"] = "/hospitals";
    if (category?.category_parent_id) {
      breadcrumbs[_.capitalize(categoryName)] = `/hospitals/${categoryName}`;
    }
    breadcrumbs[_.capitalize(categoryName)] = `/hospitals/${categoryName}`;
  }
  if (listingType === "clinic_category_india_listing") {
    let categoryModel = categoryName;
    breadcrumbs["Clinics"] = "/clinics";
    if (category?.category_parent_id) {
      breadcrumbs[
        _.capitalize(categoryModel)
      ] = `/clinics/${categoryName}/india`;
    }
    breadcrumbs[_.capitalize(categoryModel)] = `/clinics/${categoryName}/india`;
  }
  if (
    [
      "hospital_category_state_listing",
      "hospital_category_city_listing",
    ].includes(listingType)
  ) {
    // console.log(city_state_country.slug);

    breadcrumbs["Hospitals"] = "/hospitals";
    breadcrumbs[_.capitalize(categoryName)] = `/hospitals/${categoryName}`;
    breadcrumbs[
      _.capitalize(city_state_country.slug)
    ] = `/hospitals/${categoryName}/${city_state_country.slug}`;
  }
  if (
    ["clinic_category_state_listing", "clinic_category_city_listing"].includes(
      listingType
    )
  ) {
    // categoryModel = $this->slugs[0]->sluggable;
    breadcrumbs["Clinics"] = "/clinics";
    breadcrumbs[_.capitalize(categoryName)] = `/clinics/${categoryName}`;
    breadcrumbs[
      _.capitalize(city_state_country.slug)
    ] = `/clinics/${categoryName}/${city_state_country.slug}`;
  }
  //   console.log(breadcrumbs);

  return breadcrumbs;
}
