class QueryRepository {
  async getQueryWithParametersAdded(sql, params) {
    params.forEach((value) => {
      if (typeof value === "string") {
        sql = sql.replace("?", `"${value}"`);
      }
      if (typeof value === "object") {
        if (Array.isArray(value)) {
          sql = sql.replace(
            "?",
            value
              .map((element) =>
                typeof element === "string" ? `"${element}"` : element
              )
              .join(",")
          );
        } else {
          sql = sql.replace("?", value);
        }
      }
      if (["number", "boolean"].includes(typeof value)) {
        sql = sql.replace("?", value.toString());
      }
    });
    return sql;
  }
}
export default QueryRepository;
