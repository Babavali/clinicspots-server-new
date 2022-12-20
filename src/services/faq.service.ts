import { createQueryBuilder } from "typeorm";
import { getQueryManager } from "../core/dataLayes/manager";
import { Category } from "../entity/category.entity";
import { CategoryFaq } from "../entity/category.faq.entity";
import { Faq } from "../entity/faq.entity";
import { Tag } from "../entity/tag.entity";
import { Taggable } from "../entity/taggable.entity";

export async function getFAQ(
  pageType: string,
  category,
  cityStateCountry,
  categorySlug
) {
  // console.log(pageType);

  const Label = "Frequently Asked Questions";
  let faqs = [];
  if (category?.category_id) {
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
        .select(["faq.question", "faq.answer"])
        .where("faq.id=catfaq.faq_id")
        .andWhere("faq.status_id = 1");
      if (
        [
          "hospital_category_india_listing",
          "clinic_category_india_listing",
          "hospital_category_state_listing",
          "clinic_category_state_listing",
        ].includes(pageType)
      ) {
        if (category?.category_id) {
          // console.log(category.category_id);

          faq = faq
            .leftJoin(
              CategoryFaq,
              "catfaq",
              "catfaq.category_id = :categoryId",
              {
                categoryId: category.category_id,
              }
            )

            .leftJoin(
              Taggable,
              "taggable",
              "taggable.taggable_id = faq.id AND taggable.taggable_type = 'Faq'"
            )
            .leftJoin(Tag, "tag", "tag.id = taggable.tag_id")
            .where("tag.owner_type != 'City'");
        }
      } else if (
        [
          "hospital_category_city_listing",
          "clinic_category_city_listing",
        ].includes(pageType)
      ) {
        if (category?.category_id) {
          faq = faq
            .innerJoin(
              CategoryFaq,
              "catfaq",
              "catfaq.category_id = :categoryId",
              {
                categoryId: category.category_id,
              }
            )
            .leftJoin(
              Taggable,
              "taggable",
              "taggable.taggable_id = faq.id AND taggable.taggable_type = 'Faq'"
            )
            .leftJoin(Tag, "tag", "tag.id = taggable.tag_id")
            .where("tag.owner_type = 'City'")
            .andWhere("tag.owner_id != :cityId", { cityId: cityStateCountry });
        }
      } else if (pageType === "hospital_india") {
        faq = faq.leftJoin(Tag, "tag", "tag.tag = 'Hospitals In India'");
      } else if (pageType === "clinic_india") {
        faq = faq.leftJoin(Tag, "tag", "tag.tag = 'Clinics In India'");
      }
      console.log(faq.limit(10).getRawMany());
      return { label: Label, data: faq.limit(10).getRawMany() };
    } else return { label: Label, data: [] };
  } else return { label: Label, data: [] };
}
