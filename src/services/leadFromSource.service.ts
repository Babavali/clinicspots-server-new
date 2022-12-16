export function getLeadFromSource(metaData, listingType, categoryName) {
  let lead_form_source = [
    {
      source: "",
      service: null,
      specialization: null,
    },
  ];
  let category = metaData.category;
  let type = metaData.type;
  let location = metaData.location;

  let lfs = !category ? `${category}'-'` : "";
  lfs = !type ? `${type}'-'` : "hospital-or-clinic-";
  lfs = !location ? `'in-'${location}` : "";

  lead_form_source["source"] = lfs;

  if (
    listingType in
    [
      "category_india_listing",
      "clinic_category_india_listing",
      "category_state_listing",
      "clinic_category_state_listing",
      "category_city_listing",
      "clinic_category_city_listing",
    ]
  ) {
    let categoryModel = categoryName;

    if (categoryModel.specializations.length >= 1) {
      lead_form_source["specialization"] = [
        {
          id: categoryModel.specializations[0].id,
          name: categoryModel.specializations[0].adjective,
        },
      ];
    }
  }

  return lead_form_source || [];
}
function setMetaData() {
  // $listingType = $this->listingType;
  // 	$category = '';
  // 	$type = '';
  // 	$location = '';
  // 	if (in_array($listingType, [
  // 		'category_india_listing',
  // 		'clinic_category_india_listing',
  // 		'category_state_listing',
  // 		'clinic_category_state_listing',
  // 		'category_city_listing',
  // 		'clinic_category_city_listing'
  // 	])) {
  // 		$category = $this->slugs[0]->sluggable->name;
  // 		$category_type = $this->slugs[0]->sluggable->facility_listing_type;
  // 		$type = in_array($category_type, ['Hospital', 'Clinic']) ? $category_type : 'Center';
  // 		$location = isset($this->slugs[1]) ? $this->slugs[1]->sluggable->name : 'India';
  // 	} elseif (in_array(
  // 		$listingType,
  // 		[
  // 			'hospital_country_listing',
  // 			'clinic_country_listing',
  // 		]
  // 	)) {
  // 		$type = strpos($listingType, 'clinic') === false ? 'Hospital' : 'Clinic';
  // 		$location = isset($this->slugs[0]) ? $this->slugs[0]->sluggable->name : null;
  // 	} elseif (in_array($listingType, [
  // 		'category_country_listing',
  // 		'clinic_category_country_listing'
  // 	])) {
  // 		$type = strpos($listingType, 'clinic') === false ? 'Hospital' : 'Clinic';
  // 		$category = $this->slugs[0]->sluggable->name;
  // 		$location = isset($this->slugs[1]) ? $this->slugs[1]->sluggable->name : null;
  // 	} elseif (
  // 		in_array($listingType, [
  // 			'hospital_city_listing',
  // 			'clinic_city_listing',
  // 			'hospital_area_listing',
  // 			'clinic_area_listing',
  // 		])
  // 	) {
  // 		$type = strpos($listingType, 'clinic') === false ? 'Hospital' : 'Clinic';
  // 		$location =
  // 			(strpos($listingType, 'area') !== false ? $this->slugs[1]->sluggable->name . ', ' : '') .
  // 			$this->slugs[0]->sluggable->name;
  // 	} elseif ($listingType === 'hospital_india') {
  // 		$type = 'Hospital';
  // 		$location = 'India';
  // 	} elseif ($listingType === 'clinic_india') {
  // 		$type = 'Clinic';
  // 		$location = 'India';
  // 	} elseif ($listingType === 'hospital_state_listing') {
  // 		$type = 'Hospital';
  // 		$location = $this->slugs[0]->sluggable->name;
  // 	}
  // 	$this->metaData = compact('category', 'type', 'location');
}
