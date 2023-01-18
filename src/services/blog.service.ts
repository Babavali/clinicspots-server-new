import _, { lowerCase } from "lodash";
import { container } from "../loaders/container";
import { getImageUrl } from "./image.service";
import config from "../config";
import cls from "../plugins/cls";

class BlogService {
  protected page: any;
  protected blog: any;
  protected title: string;
  protected description: string;
  protected body: string;

  protected blogRepo = container.cradle.blogRepo;

  async blogPage(blogSlug: string) {
    this.page = await cls.get("page");

    const blog = await this.blogRepo.getBlogBySlug(blogSlug);
    this.blog = blog;
    this.title = blog?.title;
    this.description = blog?.description;
    this.body = blog?.body;

    // blog.category_name = _.compact(
    //   _.uniq(
    //     blog.category_name.map((obj: { name: string }) => {
    //       return obj.name;
    //     })
    //   )
    // );

    blog.category_name = _.uniqBy(
      blog?.category_name,
      function (obj: { name: string; slug: string }) {
        return obj.name;
      }
    ).map((category) => {
      return {
        name: category.name,
        slug: category.slug,
      };
    });

    // blog.service_id = _.compact(
    //   _.uniq(
    //     blog.service_id.map((obj: { id: number }) => {
    //       return obj.id;
    //     })
    //   )
    // );

    //Remove Duplicates new method
    blog.category_id = [...new Set(blog.category_id)];

    blog.tag = _.uniqBy(
      blog?.tag,
      function (obj: { tag: string; type: string; id: number }) {
        return obj.tag;
      }
    ).map((tags) => {
      return {
        tag: tags.tag,
        type: tags.type,
        id: tags.id,
      };
    });

    let result = {
      id: blog?.id,
      name: blog?.name,
      type: blog?.type,
      slug: blog?.slug || null,
      url: `/blog/${blog?.slug}`,
      title: blog?.title,
      description: blog?.description,
      author: {
        bio: blog?.author.bio,
        type: "Employee",
        full_name: `${blog?.author.first_name} ${blog?.author.last_name}`,
        title: blog?.author.title,
        website: blog?.author.website,
      },
      medical_reviewer: {
        full_name: blog?.doctor?.first_name
          ? `${blog?.doctor?.first_name} ${blog?.doctor?.last_name}`
          : null,
        url: blog?.doctor?.website,
        bio: blog?.doctor?.bio,
        gender: blog?.doctor?.gender,
        educations: blog?.doctor?.education ? [blog?.doctor?.education] : [],
        display_picture: blog?.doctor?.doctor_image?.name
          ? {
              url: getImageUrl(
                blog.doctor.doctor_image.name,
                "facility_profile_desktop"
              ),
              alt_text: `${blog?.doctor?.first_name}'s image`,
            }
          : null,
      },
      last_edit: this.getLastEditAttribute(blog?.updated_at, blog?.created_at),
      category: blog?.category_name,
      views_count: blog?.view_count,
      // body: blog?.body,
    };

    return {
      blog: result,
      title: this.title,
      description: this.description,
      breadcrumbs: {
        Home: "/",
        Blogs: "/blogs",
        [this.blog.title]: this.page.url,
      },
      canonical_url: await this.getCanonicalUrl(),
      keywords: !this?.page?.meta_data["keywords"]
        ? ""
        : this?.page?.meta_data["keywords"].join(),
      leadTemplates: this.body.match("/%##LEAD_FORM=([1-9][0-9]*)##%/") || [],
      lead_form_source: this.getLeadFormSource(),
      parent_child_blogs: await this.getParentChildBlogs(
        blog?.category_id,
        blog?.id
      ),
      faq: await this.getFaq(blog?.tag_id),
      related_facility_listing: await this.getRelatedFacilityListing(
        blog?.category_id,
        blog?.tag,
        blog?.category_name
      ),
      related_questions: await this.getRelatedQuestions(
        blog?.category_id,
        blog?.tag
      ),
      related_cost_pages: await this.getRelatedCostPages(blog?.category_id),
      related_doctor_listing: await this.getRelatedDoctorListing(
        blog?.category_id,
        blog?.tag
      ),
    };
  }

  async getRelatedDoctorListing(category_id, tag) {
    let related_doctor_listing: any = {
      label: "Related Doctors",
      links: {},
    };
    const doctors: any = await this.blogRepo.getRelatedDoctorListing(
      category_id,
      tag
    );
    if (doctors.length > 2) {
      for (let i = 0; i < doctors.length; i++) {
        related_doctor_listing.links[doctors[i].id] = {
          name: doctors[i].name,
          url: doctors[i].url,
          image: doctors[i].image,
          location: doctors[i].location,
          speciality: doctors[i].speciality,
        };
      }
    }
    return related_doctor_listing;
  }

  async getRelatedQuestions(category_id, tag) {
    let related_questions: any = {
      label: "Related Questions",
      links: {},
    };

    const questions: any = await this.blogRepo.getRelatedQuestions(
      category_id,
      tag
    );
    return questions;
  }

  async getRelatedCostPages(category_id) {
    let related_cost_pages: any = {
      label: "Cost of Heart Treatment in India",
      links: {},
    };
    const costPages: any = await this.blogRepo.getRelatedCostPages(category_id);
    if (costPages.length > 2) {
      for (let i = 0; i < costPages.length; i++) {
        related_cost_pages.links[
          `${costPages[i].service_name} - $${costPages[i].avg}`
        ] = costPages[i].page_url;
      }
    }
    return related_cost_pages;
  }

  async getRelatedFacilityListing(category_id, tag, category_name) {
    let related_facility_listing: any = {
      label: "Related Facility Listing",
      links: {},
    };

    // if (tag) {
    const facilities: any = await this.blogRepo.getRelatedFacilityListing(
      category_id,
      tag
    );
    //TODO(work on categoryCityFacilityCount)
    if (facilities.length > 2) {
      for (let i = 0; i < facilities.length; i++) {
        related_facility_listing.links[
          `${facilities[i].category_name} Hospitals in ${facilities[i].name}`
        ] = `/hospitals/${facilities[i].category_slug}/${facilities[i].city_slug}`;
      }
    } else {
      for (let i = 0; i < category_name.length; i++) {
        related_facility_listing.links[
          `${category_name[i].name} Hospitals in India`
        ] = `/hospitals/${category_name[i].slug}/india`;
      }
    }

    return related_facility_listing;
  }

  async getFaq(tag_id) {
    let faqs = await this.blogRepo.getFaq(tag_id);
    let result: any = {
      label: "Frequently Asked Questions",
      data: [],
    };
    for (let i = 0; i < faqs.length; i++) {
      result.data[i] = {
        question: faqs[i].question,
        answer: faqs[i].answer,
      };
    }
    return result;
  }

  async getParentChildBlogs(category_id, id) {
    let ids: any = [
      {
        label: "",
        description: "",
        url: "",
        banner: "",
        slug: "",
      },
    ];

    const blogs = await this.blogRepo.getParentChildBlogs(category_id, id);
    for (let i = 0; i < blogs.length; i++) {
      ids[i] = {
        label: blogs[i].title,
        description: blogs[i].description,
        url: `/blog/${blogs[i].slug}`,
        banner: blogs[i].banner,
        slug: blogs[i].slug,
      };
    }

    return ids;
  }

  //TODO(make many to many relation between category and specialization then only this leadfromsource will work)
  getLeadFormSource() {
    let lead_form_source = {
      source: "",
      // TODO
      service: null,
      specialization: null,
    };
    // lead_form_source.source = `${facilityCity}-${facilitySlug}`;

    return lead_form_source;
  }

  async getCanonicalUrl() {
    const frontendHost = config.app.frontend_host;
    const frontendPath = await cls.get("X-PUBLIC-URL");

    return this?.page?.canonical_url || `${frontendHost}${frontendPath || ""}`;
  }

  getLastEditAttribute(updated_at: any, created_at: any) {
    const monthNames = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "June",
      "July",
      "Aug",
      "Sept",
      "Oct",
      "Nov",
      "Dec",
    ];

    if (updated_at.valueOf() > created_at.valueOf())
      return `Updated on ${updated_at.getDate()}th, ${
        monthNames[updated_at.getMonth()]
      }'${updated_at.getFullYear() % 100}`;
    else
      return `Created on ${created_at.getDate()}th, ${
        monthNames[created_at.getMonth()]
      }'${created_at.getFullYear() % 100}`;
  }
}

export default BlogService;
