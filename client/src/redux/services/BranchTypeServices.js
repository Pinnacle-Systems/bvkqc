import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { BRANCH_TYPE_API } from "../../Api";

const BASE_URL = process.env.REACT_APP_SERVER_URL;

// Branch Type master: GET /branchType, GET /:id, POST { name, active? }, PUT /:id, DELETE /:id.
// The same list feeds the Buyer Master "Add Branch" dropdown, so every change refreshes it.
const BranchTypeApi = createApi({
  reducerPath: "branchType",
  baseQuery: fetchBaseQuery({
    baseUrl: BASE_URL,
  }),
  tagTypes: ["BranchType"],
  endpoints: (builder) => ({
    getBranchType: builder.query({
      query: (params) => ({
        url: BRANCH_TYPE_API,
        method: "GET",
        params,
      }),
      providesTags: ["BranchType"],
    }),
    getBranchTypeById: builder.query({
      query: (id) => ({
        url: `${BRANCH_TYPE_API}/${id}`,
        method: "GET",
      }),
      providesTags: ["BranchType"],
    }),
    addBranchType: builder.mutation({
      query: (payload) => ({
        url: BRANCH_TYPE_API,
        method: "POST",
        body: payload,
      }),
      invalidatesTags: ["BranchType"],
    }),
    updateBranchType: builder.mutation({
      query: (payload) => {
        const { id, ...body } = payload;
        return {
          url: `${BRANCH_TYPE_API}/${id}`,
          method: "PUT",
          body,
        };
      },
      invalidatesTags: ["BranchType"],
    }),
    deleteBranchType: builder.mutation({
      query: (id) => ({
        url: `${BRANCH_TYPE_API}/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["BranchType"],
    }),
  }),
});

export const {
  useGetBranchTypeQuery,
  useGetBranchTypeByIdQuery,
  useAddBranchTypeMutation,
  useUpdateBranchTypeMutation,
  useDeleteBranchTypeMutation,
} = BranchTypeApi;

export default BranchTypeApi;
