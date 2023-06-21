import { Segments, celebrate } from "celebrate";
import Joi from "../plugins/joi";

const bodySchema = Joi.object().keys({
  name: Joi.string().trim().min(2).max(255).required().messages({
    "any.required": "Name is required!",
    "string.min": "Name must contain atleast 2 letters!",
    "string.max": "Name must not contain letters greater than 255!",
  }),
  email: Joi.string().email().required(),
  phone: Joi.string()
    .regex(/^[\+]?[(]?[0-9]{3}[)]?[-\s\.]?[0-9]{3}[-\s\.]?[0-9]{4,6}$/)
    .messages({ "string.pattern.base": `Enquirer phone number not valid` })
    .required(),
  message: Joi.string().min(0).max(5000).trim().allow(null),
  form_position: Joi.string().min(0).max(500).trim().allow(null),
  source: Joi.string().min(0).max(1000).allow(null),
  city: Joi.string().min(0).max(1000).allow(null)
});

export default celebrate({ [Segments.BODY]: bodySchema });
