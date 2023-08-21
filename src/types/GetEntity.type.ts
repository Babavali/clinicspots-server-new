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
