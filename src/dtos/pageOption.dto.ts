import { Type } from "class-transformer";
import { IsEnum, IsInt, IsOptional, Max, Min } from "class-validator";
enum Order {
  ASC = "ASC",
  DESC = "DESC",
}

export class PageOptionsDto {
  constructor({ page, perPage }) {
    this.page = page;
    this.perPage = perPage;
  }
  @IsEnum(Order)
  @IsOptional()
  readonly order?: Order = Order.ASC;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  readonly page: number = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(15)
  @IsOptional()
  readonly perPage: number = 10;

  get skip(): number {
    return (this.page - 1) * this.perPage;
  }
}
