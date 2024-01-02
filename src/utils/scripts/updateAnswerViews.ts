// import { startOfMonth, format, endOfMonth, addDays } from "date-fns";

// import Connection = require("./connection");

// async function updateAnswerViews() {
//   try {
//     let counter: number = 0;

//     while (counter == 0) {
//       const views = await Connection.select("*")
//         .from("views")
//         .where({ viewable_type: "Answer" })
//         .andWhere(
//           "views.created_at",
//           ">=",
//           format(startOfMonth(new Date()), "yyyy-MM-dd HH:mm:ss")
//         )
//         .andWhere(
//           "views.created_at",
//           "<=",
//           format(endOfMonth(new Date()), "yyyy-MM-dd HH:mm:ss")
//         );

//       for (const view of views) {
//         const specificViews = await Connection("views")
//           .select(Connection.raw("SUM(count) as total_count"))
//           .where({
//             viewable_id: view.viewable_id,
//             viewable_type: "Answer",
//           })
//           .andWhere(
//             "views.created_at",
//             ">=",
//             format(startOfMonth(new Date()), "yyyy-MM-dd HH:mm:ss")
//           )
//           .andWhere(
//             "views.created_at",
//             "<=",
//             format(endOfMonth(new Date()), "yyyy-MM-dd HH:mm:ss")
//           )
//           .groupBy("viewable_id", "viewable_type", "created_at");

//         const totalCounts: number[] = specificViews.map(
//           (row) => row.total_count
//         );
//         const sumOfCounts: number = totalCounts.reduce(
//           (sum, count) => sum + count,
//           0
//         );
//         console.log(sumOfCounts, view.viewable_id, view.viewable_type);

//         await Connection("views")
//           .del()
//           .where({
//             viewable_id: view.viewable_id,
//             viewable_type: "Answer",
//           })
//           .andWhere(
//             "views.created_at",
//             ">=",
//             format(startOfMonth(new Date()), "yyyy-MM-dd HH:mm:ss")
//           )
//           .andWhere(
//             "views.created_at",
//             "<=",
//             format(endOfMonth(new Date()), "yyyy-MM-dd HH:mm:ss")
//           );

//         await Connection("views")
//           .insert({
//             viewable_id: view.viewable_id,
//             viewable_type: "Answer",
//             count: sumOfCounts,
//             viewed_at: format(
//               addDays(startOfMonth(new Date()), 15),
//               "yyyy-MM-dd HH:mm:ss"
//             ),
//             created_at: format(
//               addDays(startOfMonth(new Date()), 15),
//               "yyyy-MM-dd HH:mm:ss"
//             ),
//             updated_at: format(
//               addDays(startOfMonth(new Date()), 15),
//               "yyyy-MM-dd HH:mm:ss"
//             ),
//           })
//           .then(() => {
//             console.log("View Updated");
//           })
//           .catch((err: Error) => {
//             console.log(err);
//             process.exit(0);
//           });
//       }
//       counter += 1;
//     }
//   } catch (error) {
//     console.error("ERROR => ", (error as Error).message);
//     process.exit(0);
//   }
// }
// export default updateAnswerViews;
