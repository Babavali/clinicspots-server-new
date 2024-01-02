// import { startOfMonth, format, addDays, endOfMonth } from 'date-fns';

// import Connection = require("./connection");

// async function updateFacilityViews() {
//     try {
//         let counter: number = 0;

//         while (counter == 0) {
//             const views = await Connection
//                 .select("*")
//                 .from("views")
//                 .where({ viewable_type: "Facility" })
//                 .andWhere({ type: "VIEW" })
//                 .andWhere("views.created_at", "<=", format(endOfMonth(new Date()), 'yyyy-MM-dd HH:mm:ss'))
//                 .andWhere("views.created_at", ">=", format(startOfMonth(new Date()), 'yyyy-MM-dd HH:mm:ss'));

//             const uniqueViews = views.filter((view, index, array) => {
//                 return array.findIndex((e) => e.viewable_id === view.viewable_id) === index;
//             });

//             const impressions = await Connection
//                 .select("*")
//                 .from("views")
//                 .where({ viewable_type: "Facility" })
//                 .andWhere({ type: "IMPRESSION" })
//                 .andWhere("views.created_at", "<=", format(endOfMonth(new Date()), 'yyyy-MM-dd HH:mm:ss'))
//                 .andWhere("views.created_at", ">=", format(startOfMonth(new Date()), 'yyyy-MM-dd HH:mm:ss'));

//             const uniqueImpressions = impressions.filter((impression, index, array) => {
//                 return array.findIndex((e) => e.viewable_id === impression.viewable_id) === index;
//             });

//             for (const view of uniqueViews) {
//                 const specificViews = await Connection("views")
//                     .select(Connection.raw("SUM(count) as total_count"))
//                     .where({
//                         viewable_id: view.viewable_id,
//                         viewable_type: "Facility",
//                         type: "VIEW"
//                     })
//                     .andWhere("views.created_at", "<=", format(endOfMonth(new Date()), 'yyyy-MM-dd HH:mm:ss'))
//                     .andWhere("views.created_at", ">=", format(startOfMonth(new Date()), 'yyyy-MM-dd HH:mm:ss'))
//                     .groupBy("viewable_id", "viewable_type", "created_at", "type");

//                 const totalCounts: number[] = specificViews.map(
//                     (row) => row.total_count
//                 );
//                 const sumOfCounts: number = totalCounts.reduce(
//                     (sum, count) => sum + count,
//                     0
//                 );
//                 console.log(sumOfCounts, view.viewable_id, view.viewable_type);

//                 await Connection("views").del().where({
//                     viewable_id: view.viewable_id,
//                     viewable_type: "Facility",
//                     type: "VIEW"
//                 })
//                     .andWhere("views.created_at", "<=", format(endOfMonth(new Date()), 'yyyy-MM-dd HH:mm:ss'))
//                     .andWhere("views.created_at", ">=", format(startOfMonth(new Date()), 'yyyy-MM-dd HH:mm:ss'));

//                 if (sumOfCounts > 0) {
//                     await Connection("views")
//                         .insert({
//                             viewable_id: view.viewable_id,
//                             viewable_type: "Facility",
//                             count: sumOfCounts,
//                             type: "VIEW",
//                             viewed_at: format(addDays(startOfMonth(new Date()), 15), 'yyyy-MM-dd HH:mm:ss'),
//                             created_at: format(addDays(startOfMonth(new Date()), 15), 'yyyy-MM-dd HH:mm:ss'),
//                             updated_at: format(addDays(startOfMonth(new Date()), 15), 'yyyy-MM-dd HH:mm:ss'),
//                         })
//                         .then(() => {
//                             console.log("View Updated");
//                         })
//                         .catch((err: Error) => {
//                             console.log(err);
//                             process.exit(0);
//                         });
//                 }
//             }
//             for (const impression of uniqueImpressions) {
//                 const specificImpression = await Connection("views")
//                     .select(Connection.raw("SUM(count) as total_count"))
//                     .where({
//                         viewable_id: impression.viewable_id,
//                         viewable_type: "Facility",
//                         type: "IMPRESSION"
//                     })
//                     .andWhere("views.created_at", "<=", format(endOfMonth(new Date()), 'yyyy-MM-dd HH:mm:ss'))
//                     .andWhere("views.created_at", ">=", format(startOfMonth(new Date()), 'yyyy-MM-dd HH:mm:ss'))
//                     .groupBy("viewable_id", "viewable_type", "created_at", "type");

//                 const totalCounts: number[] = specificImpression.map(
//                     (row) => row.total_count
//                 );
//                 const sumOfCounts: number = totalCounts.reduce(
//                     (sum, count) => sum + count,
//                     0
//                 );
//                 console.log(
//                     sumOfCounts,
//                     impression.viewable_id,
//                     impression.viewable_type
//                 );

//                 await Connection("views").del().where({
//                     viewable_id: impression.viewable_id,
//                     viewable_type: "Facility",
//                     type: "IMPRESSION"
//                 })
//                     .andWhere("views.created_at", "<=", format(endOfMonth(new Date()), 'yyyy-MM-dd HH:mm:ss'))
//                     .andWhere("views.created_at", ">", format(startOfMonth(new Date()), 'yyyy-MM-dd HH:mm:ss'));

//                 if (sumOfCounts > 0) {
//                     await Connection("views")
//                         .insert({
//                             viewable_id: impression.viewable_id,
//                             viewable_type: "Facility",
//                             count: sumOfCounts,
//                             type: "IMPRESSION",
//                             viewed_at: format(addDays(startOfMonth(new Date()), 15), 'yyyy-MM-dd HH:mm:ss'),
//                             created_at: format(addDays(startOfMonth(new Date()), 15), 'yyyy-MM-dd HH:mm:ss'),
//                             updated_at: format(addDays(startOfMonth(new Date()), 15), 'yyyy-MM-dd HH:mm:ss'),
//                         })
//                         .then(() => {
//                             console.log("Impression Updated");
//                         })
//                         .catch((err: Error) => {
//                             console.log(err);
//                             process.exit(0);
//                         });
//                 }
//             }
//             counter += 1;
//         }
//     } catch (error) {
//         console.error("ERROR => ", (error as Error).message);
//         process.exit(0);
//     }
// }
// export default updateFacilityViews;
