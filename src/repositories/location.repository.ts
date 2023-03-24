import { getQueryManager } from "../core/dataLayes/manager";
import { City, State } from "../entity";
import DbException from "../exceptions/Db.exception";

class LocationRepository {
  async getCityIdsByCountryId(countryId: number) {
    try {
      const cities = await getQueryManager()
        .createQueryBuilder(City, "city")
        .select("city.id as id")
        .innerJoin(State, "state")
        .where("city.state_id = state.id AND state.country_id = :countryId", {
          countryId,
        })
        .getRawMany();
      let ids: number[] = [];
      cities.forEach((city) => {
        ids.push(city.id);
      });
      return ids;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getCountryIdFromCityId(cityId: number) {
    try {
      const country = await getQueryManager()
        .createQueryBuilder(City, "city")
        .select("state.country_id as id")
        .innerJoin(State, "state")
        .where("city.state_id = state.id AND city.id = :cityId", {
          cityId,
        })
        .getRawOne();
      return country?.id;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }

  async getCountryIdFromStateId(stateId: number) {
    try {
      const country = await getQueryManager()
        .createQueryBuilder(State, "state")
        .select("state.country_id as id")
        .where("state.id = :stateId", {
          stateId,
        })
        .getRawOne();
      return country?.id;
    } catch (error: any) {
      throw new DbException({ message: error?.message });
    }
  }
}

export default LocationRepository;
