import { createQueryBuilder } from "typeorm";
import { getQueryManager } from "../core/dataLayes/manager";
import { Faq } from "../entity/faq.entity";

export async function getFAQ(
  pageType: string,
  category,
  cityStateCountry,
  categorySlug
) {
  const Label = "Frequently Asked Questions";
  let faqs = [];
  if (
    [
      "hospital_category_india_listing",
      "clinic_category_india_listing",
      "hospital_category_state_listing",
      "clinic_category_state_listing",
      "hospital_category_city_listing",
      "clinic_category_city_listing",
      "hospital_india",
      "clinic_india",
    ].includes(pageType)
  ) {
    let faq = getQueryManager()
      .createQueryBuilder(Faq, "faq")
      .where("faq.status_id = 1");
    if (
      [
        "hospital_category_india_listing",
        "clinic_category_india_listing",
        "hospital_category_state_listing",
        "clinic_category_state_listing",
      ].includes(pageType)
    ) {
      console.log(category);

      // if(category)
      // faq = faq.
    }
  }
  //     $faqs = Faq::select('question', 'answer')->where('status_id', 1);
  //     if (in_array($this->listingType, ['category_india_listing', 'clinic_category_india_listing', 'category_state_listing', 'clinic_category_state_listing'])) {
  //         // slug count 1
  //         $faqs = $faqs
  //             ->whereHas('categories', function ($query) use ($slugs) {
  //                 $query->where('categories.id', $slugs[0]->sluggable_id);
  //             })
  //             ->whereDoesnthave('tags', function ($query) {
  //                 $query->where('tags.owner_type', 'City');
  //             });
  //     } elseif (in_array($this->listingType, ['category_city_listing', 'clinic_category_city_listing'])) {
  //         // slug count 2
  //         $faqs = $faqs
  //             ->whereHas('categories', function ($query) use ($slugs) {
  //                 $query->where('categories.id', $slugs[0]->sluggable_id);
  //             })
  //             ->whereDoesnthave('tags', function ($query) use ($slugs) {
  //                 $query->where('tags.owner_type', 'City')->where('tags.owner_id', '<>', $slugs[1]->sluggable_id);
  //             });
  //     } elseif ($this->listingType == 'hospital_india') {
  //         $faqs = $faqs->whereHas('tags', function ($query) {
  //             $query->where('tags.tag', 'Hospitals In India');
  //         });
  //     } elseif ($this->listingType == 'clinic_india') {
  //         $faqs = $faqs->whereHas('tags', function ($query) {
  //             $query->where('tags.tag', 'Clinics In India');
  //         });
  //     }
  //     $faqs = $faqs->limit(8)->get();
  // }
}
