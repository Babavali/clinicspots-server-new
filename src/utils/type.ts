import { Request } from "express";
import { Page } from "../entity";

export type LooseObject = {
  [key: string]: any;
};

export type CustomRequest = Request & {
  siteUrl: string;
  page: Page | undefined;
  xPublicUrl: string;
  previousURL: string;
  device: any;
};

export type FilteringObj = {
  gender?: string;
  experience?: string;
  rating?: string;
  answer_count?: string;
  sort?: string;
  date?: string;
  lead_date_from?: string;
  lead_date_to?: string;
  is_new?: number;
  page?: string;
  per_page?: string;
  start_date?: string;
  end_date?: string;
  name?: string;
  phone?: string;
  specialization?: string;
  city_id?: number;
  specialization_id?: number;
  area_id?: number;
  facility_ids?: any;
  country_ids?: any;
  service_ids?: any;
  city_ids?: any;
  specialization_ids?: any;
  area_ids?: any;
  product_pages?: any;
};
