import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { MACHINE_OIL_LEAKAGE_API } from "../../Api";

const BASE_URL = process.env.REACT_APP_SERVER_URL;

const machineOilLeakageApi = createApi({
  reducerPath: "machineOilLeakage",
  baseQuery: fetchBaseQuery({
    baseUrl: BASE_URL,
  }),
  tagTypes: ["MachineOilLeakage"],
  endpoints: (builder) => ({
    // params: { companyId, date: "YYYY-MM-DD" }
    getDailyOilLeakage: builder.query({
      query: ({ params }) => ({
        url: `${MACHINE_OIL_LEAKAGE_API}/daily`,
        method: "GET",
        headers: {
          "Content-type": "application/json; charset=UTF-8",
        },
        params,
      }),
      providesTags: ["MachineOilLeakage"],
    }),
    // payload: { companyId, date, userId, items: [{ machineId, status }] }
    saveDailyOilLeakage: builder.mutation({
      query: (payload) => ({
        url: `${MACHINE_OIL_LEAKAGE_API}/daily`,
        method: "POST",
        body: payload,
        headers: {
          "Content-type": "application/json; charset=UTF-8",
        },
      }),
      invalidatesTags: ["MachineOilLeakage"],
    }),
    // params: { companyId, month: "YYYY-MM" }
    getMonthlyOilLeakage: builder.query({
      query: ({ params }) => ({
        url: `${MACHINE_OIL_LEAKAGE_API}/monthly`,
        method: "GET",
        headers: {
          "Content-type": "application/json; charset=UTF-8",
        },
        params,
      }),
      providesTags: ["MachineOilLeakage"],
    }),
    // params: { companyId, fromDate: "YYYY-MM-DD", toDate: "YYYY-MM-DD" }
    getOilLeakageReport: builder.query({
      query: ({ params }) => ({
        url: `${MACHINE_OIL_LEAKAGE_API}/report`,
        method: "GET",
        headers: {
          "Content-type": "application/json; charset=UTF-8",
        },
        params,
      }),
      providesTags: ["MachineOilLeakage"],
    }),
    // payload: { companyId, month, userId, items: [{ machineId, day, status }] }
    saveMonthlyOilLeakage: builder.mutation({
      query: (payload) => ({
        url: `${MACHINE_OIL_LEAKAGE_API}/monthly`,
        method: "POST",
        body: payload,
        headers: {
          "Content-type": "application/json; charset=UTF-8",
        },
      }),
      invalidatesTags: ["MachineOilLeakage"],
    }),
  }),
});

export const {
  useGetDailyOilLeakageQuery,
  useSaveDailyOilLeakageMutation,
  useGetMonthlyOilLeakageQuery,
  useSaveMonthlyOilLeakageMutation,
  useGetOilLeakageReportQuery,
} = machineOilLeakageApi;

export default machineOilLeakageApi;
