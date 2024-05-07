import LooseObject from "./LooseObject";

type _BaseEntity = {
  id: number;
  name: string;
  slug: string;
};

export type GetAreaEntity =
  | ({
      city_id: number;
      meta_data: LooseObject;
    } & _BaseEntity)
  | null;

export type GetCategoryEntity =
  | ({
      facility_listing_type?: string;
      parent_id?: number;
    } & _BaseEntity)
  | null;

export type GetCostEntity =
  | ({
      avg: number;
      min: number;
      max: number;
      location_name: string;
    } & _BaseEntity)
  | null;

export type GetCityEntity =
  | ({
      is_top_city: number;
      state_id: number;
      country_slug: string;
    } & _BaseEntity)
  | null;

export type GetStateEntity = ({ country_id: number } & _BaseEntity) | null;

export type GetCountryEntity =
  | ({ code: string; phonecode: number } & _BaseEntity)
  | null;

export type GetSpecEntity = (_BaseEntity & { adjective: string }) | null;

export type GetServiceEntity =
  | (_BaseEntity & { meta_data: LooseObject })
  | null;

export type GetSlugEntity = {
  slug: string;
  sluggable_id: number;
  sluggable_type: string;
} | null;

export type GetBlogEntity =
  | (Omit<_BaseEntity, "name" | "slug"> & {
      title: string;
      description: string;
      url: string;
      banner: {
        url: string | null;
        alt_text: string;
      };
    })
  | null;

export type GetPatientStoryEntity =
  | (Omit<_BaseEntity, "name" | "slug"> & {
      title: string;
      description: string;
      url: string;
      banner: {
        url: string | null;
        alt_text: string;
      };
    })
  | null;
