import { container } from "../loaders/container";

type AddLeadData = {
  lead_name: string;
  lead_email: string;
  lead_contact_country: string;
  lead_contact: string;
  message: string;
  lead_source: string;
  lead_source_url: string;
  service: number;
  specialization: number;
};
class LeadService {
  protected doctorRepo = container.cradle.doctorRepo;
  protected leadRepo = container.cradle.leadRepository;

  async addLead(body: AddLeadData) {
    try {
      let facility = await this.leadRepo.addLead(body);
      return facility;
    } catch (err) {
      throw err;
    }
  }

  async addDoctorLead(body) {
    try {
      let facility = await this.leadRepo.addDoctorLead(body);
      return facility;
    } catch (err) {
      throw err;
    }
  }

  async addPartnerLead(body) {
    try {
      let facility = await this.leadRepo.addPartnerLead(body);
      return facility;
    } catch (err) {
      throw err;
    }
  }

  async addContactUsLead(body) {
    try {
      let facility = await this.leadRepo.addContactUsLead(body);
      return facility;
    } catch (err) {
      throw err;
    }
  }
}

export default LeadService;
