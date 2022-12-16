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
  if (category?.category_name) {
    let categoryName = category?.category_name;

    if (listingType in ["hospital_country_listing"]) {
      breadcrumbs[
        category?.category_name
      ] = `/hospitals/${categorySlug?.["slug"]}`;
    }
    breadcrumbs["Hospitals"] = "/hospitals";
    breadcrumbs[categoryName] = `/hospitals/${categorySlug?.["slug"]}`;

    //   console.log(breadcrumbs);
    //TODO(check country code for turkey)
    if (
      listingType in ["hospital_category_country_listing"] &&
      city_state_country !== "Turkey"
    ) {
      // $categoryModel = $this->slugs[0]->sluggable->load('parent.slug');
      // let a = "Hospitals in "[city_state_country];
      breadcrumbs[
        "Hospitals in "[city_state_country]
      ] = `/hospitals/${city_state_country}`;
      // breadcrumbs['Hospitals' . ' in ' . $this->slugs[1]->sluggable->name] = '/hospitals/' . $this->slugs[1]->slug;
      //TODO(check for category in turkey)
      if (categoryName) {
        breadcrumbs[
          categoryName
        ] = `/hospitals/${categoryName}/${city_state_country}`;
        // $breadcrumbs[$categoryModel->parent->name] = '/hospitals/' . $categoryModel->parent->slug->slug . '/' . $this->slugs[1]->slug;
      }
      breadcrumbs[
        categoryName
      ] = `/hospitals/${categoryName}/${city_state_country}`;
      // console.log(breadcrumbs);

      // $breadcrumbs[$categoryModel->name] = '/hospitals/' . $this->slugs[0]->slug . '/' . $this->slugs[1]->slug;
    }
    if (
      listingType in
      [
        "hospital_state_listing",
        "hospital_city_listing",
        "hospital_area_listing",
      ]
    ) {
      breadcrumbs["Hospitals in {category.category_name}"] =
        "/hospitals/{$this->slugs[0]->slug}";
      if (city_state_country) {
        breadcrumbs[
          city_state_country
        ] = `/hospitals/${categoryName}/${city_state_country}`;
      }
    }
    if (
      listingType in
      ["clinic_state_listing", "clinic_city_listing", "clinic_area_listing"]
    ) {
      breadcrumbs["Clinics"] = "/clinics";
      breadcrumbs["Clinics in {category.category_name}"] =
        "/clinics/{$this->slugs[0]->slug}";
      if (city_state_country) {
        breadcrumbs[
          city_state_country
        ] = `/clinics/${categoryName}/${city_state_country}`;
      }
    }
    if (listingType === "hospitals_category_india_listing") {
      // categoryModel = $this->slugs[0]->sluggable->load('parent.slug');
      breadcrumbs["Hospitals"] = "/hospitals";
      if (categoryName) {
        breadcrumbs[categoryName] = `/hospitals/${categoryName}/india`;
      }
      breadcrumbs[categoryName] = `/hospitals/${categoryName}/india`;
    }
    if (listingType === "clinic_category_india_listing") {
      let categoryModel = categoryName;
      breadcrumbs["Clinics"] = "/clinics";
      if (categoryModel) {
        breadcrumbs[categoryModel] = `/clinics/${categoryName}/india`;
      }
      breadcrumbs[categoryModel] = `/clinics/${categoryName}/india`;
    }
    if (
      listingType in
      ["hospitals_category_state_listing", "category_city_listing"]
    ) {
      breadcrumbs["Hospitals"] = "/hospitals";
      breadcrumbs[categoryName] = `/clinics/${categoryName}`;
      breadcrumbs[
        city_state_country
      ] = `/hospitals/${categoryName}/${city_state_country}`;
    }
    if (
      listingType in
      ["clinic_category_state_listing", "clinic_category_city_listing"]
    ) {
      // categoryModel = $this->slugs[0]->sluggable;
      breadcrumbs["Clinics"] = "/clinics";
      breadcrumbs[categoryName] = `/clinics/${categoryName}`;
      breadcrumbs[
        city_state_country
      ] = `/clinics/${categoryName}/${city_state_country}`;
    }
    //   console.log(breadcrumbs);
  }
  return breadcrumbs;
}
