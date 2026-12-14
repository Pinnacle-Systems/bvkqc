import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { DEFECT_GROUP_API } from "../../Api";
import defectMasterApi from "./DefectMasterService";

const BASE_URL = process.env.REACT_APP_SERVER_URL;

// Defect lists show the group name, so refresh them whenever a group changes.
const refreshDefects = async (_arg, { dispatch, queryFulfilled }) => {
  try {
    await queryFulfilled;
    dispatch(defectMasterApi.util.invalidateTags(["Defect"]));
  } catch {
    // The mutation failed; nothing to refresh.
  }
};

const defectGroupMasterApi = createApi({
  reducerPath: "defectGroupMaster",
  baseQuery: fetchBaseQuery({
    baseUrl: BASE_URL,
  }),
  tagTypes: ["DefectGroup"],
  endpoints: (builder) => ({
    getDefectGroup: builder.query({
      query: ({ params, searchParams }) => {
        if (searchParams) {
          return {
            url: DEFECT_GROUP_API + "/search/" + searchParams,
            method: "GET",
            headers: {
              "Content-type": "application/json; charset=UTF-8",
            },
            params
          };
        }
        return {
          url: DEFECT_GROUP_API,
          method: "GET",
          headers: {
            "Content-type": "application/json; charset=UTF-8",
          },
          params
        };
      },
      providesTags: ["DefectGroup"],
    }),
    getDefectGroupById: builder.query({
      query: (id) => {
        return {
          url: `${DEFECT_GROUP_API}/${id}`,
          method: "GET",
          headers: {
            "Content-type": "application/json; charset=UTF-8",
          },
        };
      },
      providesTags: ["DefectGroup"],
    }),
    addDefectGroup: builder.mutation({
      query: (payload) => ({
        url: DEFECT_GROUP_API,
        method: "POST",
        body: payload,
        headers: {
          "Content-type": "application/json; charset=UTF-8",
        },
      }),
      invalidatesTags: ["DefectGroup"],
      onQueryStarted: refreshDefects,
    }),
    updateDefectGroup: builder.mutation({
      query: (payload) => {
        const { id, ...body } = payload;
        return {
          url: `${DEFECT_GROUP_API}/${id}`,
          method: "PUT",
          body,
        };
      },
      invalidatesTags: ["DefectGroup"],
      onQueryStarted: refreshDefects,
    }),
    deleteDefectGroup: builder.mutation({
      query: (id) => ({
        url: `${DEFECT_GROUP_API}/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["DefectGroup"],
      onQueryStarted: refreshDefects,
    }),
  }),
});

export const {
  useGetDefectGroupQuery,
  useGetDefectGroupByIdQuery,
  useAddDefectGroupMutation,
  useUpdateDefectGroupMutation,
  useDeleteDefectGroupMutation,
} = defectGroupMasterApi;

export default defectGroupMasterApi;
