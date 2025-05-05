import { Segments, celebrate } from "celebrate";
import Joi from "../plugins/joi";

const bodySchema = Joi.object().keys({
  lead_name: Joi.string().trim().min(2).max(255).required().messages({
    "any.required": "Name is required!",
    "string.min": "Name must contain atleast 2 letters!",
    "string.max": "Name must not contain letters greater than 255!",
  }),
  lead_email: Joi.string().email().required().trim(),
  lead_contact: Joi.string()
    // .regex(/^[\+]?[(]?[0-9]{3}[)]?[-\s\.]?[0-9]{3}[-\s\.]?[0-9]{4,6}$/)
    .messages({ "string.pattern.base": `Enquirer phone number not valid` })
    .trim()
    .required(),
  message: Joi.string().min(0).max(500).trim().allow(null),
  lead_source: Joi.string().max(255).allow(null).trim(),
  lead_country_code: Joi.string().min(2).max(2).required().trim(),
  lead_city: Joi.string().max(255).allow(null).trim(),
  source_url: Joi.string().max(1000).trim().allow(null),
  form_position: Joi.string().max(100).trim().allow(null),
  category_id: Joi.allow(null),
  service_id: Joi.allow(null),
  specialization_id: Joi.allow(null),
  page_title: Joi.string().max(20000).trim().allow(null),
  submitted_from: Joi.allow(null),
  submit_time: Joi.string().allow(null),
  User_IP: Joi.string().allow(null),
  doctor_id: Joi.number().allow(null)
});

export default celebrate({ [Segments.BODY]: bodySchema });
