export function getLastEditAttribute(date: Date) {
  try {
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

    if (date?.getDate() === 1)
      return `${date?.getDate()}st ${monthNames[date?.getMonth()]}'${
        date?.getFullYear() % 100
      }`;
    else if (date?.getDate() === 2)
      return `${date?.getDate()}nd ${monthNames[date?.getMonth()]}'${
        date?.getFullYear() % 100
      }`;
    else if (date?.getDate() === 3)
      return `${date?.getDate()}rd ${monthNames[date?.getMonth()]}'${
        date?.getFullYear() % 100
      }`;
    else
      return `${date?.getDate()}th ${monthNames[date?.getMonth()]}'${
        date?.getFullYear() % 100
      }`;
  } catch (error) {
    throw error;
  }
}
