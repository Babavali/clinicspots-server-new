import { PageMetaDtoParameters } from "../interfaces";

export class PageMetaDto {
  readonly page: number;
  readonly perPage: number;
  readonly total: number;
  readonly pageCount: number;
  readonly hasPreviousPage: boolean;
  readonly hasNextPage: boolean;

  constructor({ total, pageOptionsDto }: PageMetaDtoParameters) {
    this.page = pageOptionsDto?.page || 1;
    this.perPage = pageOptionsDto?.perPage || 10;
    this.total = total;
    this.pageCount = Math.ceil(this.total / this.perPage);
    this.hasPreviousPage = this.page > 1;
    this.hasNextPage = this.page < this.pageCount;
  }
}
