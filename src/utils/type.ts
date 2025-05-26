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
  facility_id?: number;
  doctor_id?: number;
  is_featured?: boolean | string | number;
};
