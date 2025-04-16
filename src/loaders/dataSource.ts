import "reflect-metadata";
import _ from "lodash";
import { DataSource } from "typeorm";
import path from "path";

// Import all entities directly to ensure they are registered
import { Area } from "../entity/area.entity";
import { Blog } from "../entity/blog.entity";
import { Category } from "../entity/category.entity";
import { City } from "../entity/city.entity";
import { Cost } from "../entity/cost.entity";
import { Country } from "../entity/country.entity";
import { Doctor } from "../entity/doctor.entity";
import { DoctorVisit } from "../entity/doctorVisit.entity";
import { Employee } from "../entity/employee.entity";
import { Facility } from "../entity/facility.entity";
import { Page } from "../entity/page.entity";
import { PatientStory } from "../entity/patientStory.entity";
import { Question } from "../entity/question.entity";
import { Service } from "../entity/service.entity";
import { ServiceProvider } from "../entity/serviceProvider.entity";
import { Slug } from "../entity/slug.entity";
import { Specialization } from "../entity/specialization.entity";
import { SpecializationOwner } from "../entity/specializationOwner.entity";
import { State } from "../entity/state.entity";
import { Tag } from "../entity/tag.entity";
import { Taggable } from "../entity/taggable.entity";
import { Media } from "../entity/media.entity";
import { Answer } from "../entity/answer.entity";
import { QuestionCategory } from "../entity/questionCategory.entity";
import { PatientStoryOwner } from "../entity/patientStoryOwner.entity";
import { Categorizable } from "../entity/categorizable.entity";
import { PublishedLogs } from "../entity/publishedLogs";

const rootDir = process.env.NODE_ENV === "development" ? "src" : "build";
const entitiesPath = path.join(process.cwd(), rootDir, "entity/**/*.{js,ts}");

export const AppDataSource = new DataSource({
  type: "mysql",
  host: process.env.MYSQL_HOST,
  port: _.toNumber(process.env.MYSQL_PORT),
  username: process.env.MYSQL_USERNAME,
  password: process.env.MYSQL_PASSWORD,
  database: process.env.MYSQL_DATABASE,
  synchronize: false,
  logging: true,
  entities: [
    // Use both approaches: explicit entity imports and glob pattern
    Area, Blog, Category, City, Cost, Country, Doctor, DoctorVisit, 
    Employee, Facility, Page, PatientStory, PatientStoryOwner, Question, 
    QuestionCategory, Service, ServiceProvider, Slug, Specialization, 
    SpecializationOwner, State, Tag, Taggable, Media, Answer, Categorizable,
    PublishedLogs,
    entitiesPath
  ],
  migrations: [],
  subscribers: [],
});