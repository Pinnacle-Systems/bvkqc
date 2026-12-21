import { FIRST_OUTPUT_INSPECTION_API } from "../../Api";
import machineOilLeakageApi from "./MachineOilLeakageService";

const jsonHeaders = { "Content-type": "application/json; charset=UTF-8" };

// First Output / Mid Inspection Report: one record per inspection sheet.
//
// Injected into the Machine Oil Leakage API, like the other QC reports: every createApi slice
// adds a reducer and a middleware to the store (already ~48), and one more can overflow the call stack.
const firstOutputInspectionApi = machineOilLeakageApi
  .enhanceEndpoints({ addTagTypes: ["FirstOutputInspection"] })
  .injectEndpoints({
    endpoints: (builder) => ({
      // params: { companyId } -> list rows { id, reportDate, inspectionType, styleNo, colour, poNo, result, ... }
      getFirstOutputInspections: builder.query({
        query: ({ params } = {}) => ({
          url: FIRST_OUTPUT_INSPECTION_API,
          method: "GET",
          headers: jsonHeaders,
          params,
        }),
        providesTags: ["FirstOutputInspection"],
      }),
      // one report with its text sections and the company name for the printed sheet
      getFirstOutputInspectionById: builder.query({
        query: (id) => ({
          url: `${FIRST_OUTPUT_INSPECTION_API}/${id}`,
          method: "GET",
          headers: jsonHeaders,
        }),
        providesTags: ["FirstOutputInspection"],
      }),
      addFirstOutputInspection: builder.mutation({
        query: (payload) => ({
          url: FIRST_OUTPUT_INSPECTION_API,
          method: "POST",
          body: payload,
          headers: jsonHeaders,
        }),
        invalidatesTags: ["FirstOutputInspection"],
      }),
      updateFirstOutputInspection: builder.mutation({
        query: (payload) => {
          const { id, ...body } = payload;
          return {
            url: `${FIRST_OUTPUT_INSPECTION_API}/${id}`,
            method: "PUT",
            body,
            headers: jsonHeaders,
          };
        },
        invalidatesTags: ["FirstOutputInspection"],
      }),
      deleteFirstOutputInspection: builder.mutation({
        query: (id) => ({
          url: `${FIRST_OUTPUT_INSPECTION_API}/${id}`,
          method: "DELETE",
        }),
        invalidatesTags: ["FirstOutputInspection"],
      }),
    }),
  });

export const {
  useGetFirstOutputInspectionsQuery,
  useGetFirstOutputInspectionByIdQuery,
  useAddFirstOutputInspectionMutation,
  useUpdateFirstOutputInspectionMutation,
  useDeleteFirstOutputInspectionMutation,
} = firstOutputInspectionApi;

export default firstOutputInspectionApi;
