import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { MENU_API } from "../../Api";

const BASE_URL = process.env.REACT_APP_SERVER_URL;

// Sidebar menu: GET /menu/:type -> active PageGroups of that PageType with their active Pages (ordered by id).
// Non-admin users only get the pages their role can read.
const MenuApi = createApi({
  reducerPath: "menu",
  baseQuery: fetchBaseQuery({
    baseUrl: BASE_URL,
  }),
  tagTypes: ["Menu"],
  endpoints: (builder) => ({
    getMenu: builder.query({
      query: ({ type, roleId, isAdmin }) => ({
        url: `${MENU_API}/${type}`,
        method: "GET",
        params: { roleId, isAdmin: isAdmin ? "true" : "false" },
      }),
      providesTags: ["Menu"],
    }),
  }),
});

export const { useGetMenuQuery } = MenuApi;

export default MenuApi;
