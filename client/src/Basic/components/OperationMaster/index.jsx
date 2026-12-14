import React, { useState } from "react";
import {
  useGetOperationQuery,
  useGetOperationByIdQuery,
  useLazyGetOperationByIdQuery,
  useAddOperationMutation,
  useUpdateOperationMutation,
  useDeleteOperationMutation,
} from "../../../redux/services/OprtaionMasterService";
import NameCodeMaster from "../CompactMaster/NameCodeMaster";
import ExcelImport from "./ExcelImport";

const api = {
  useGetQuery: useGetOperationQuery,
  useGetByIdQuery: useGetOperationByIdQuery,
  useLazyGetByIdQuery: useLazyGetOperationByIdQuery,
  useAddMutation: useAddOperationMutation,
  useUpdateMutation: useUpdateOperationMutation,
  useDeleteMutation: useDeleteOperationMutation,
};

export default function OperationMaster() {
  // The previous Excel-upload screen is kept and reachable from the header.
  const [importMode, setImportMode] = useState(false);

  if (importMode) {
    return (
      <div>
        <div className="px-5 pt-2">
          <button
            onClick={() => setImportMode(false)}
            className="text-[13px] px-3 py-1 border border-gray-400 text-gray-700 rounded bg-white hover:bg-gray-100"
          >
            &larr; Back to Operation Master
          </button>
        </div>
        <ExcelImport />
      </div>
    );
  }

  return (
    <NameCodeMaster
      title="Operation Master"
      entity="Operation"
      api={api}
      rowDelete
      deleteMessage="Are you sure you want to delete this Operation Master?"
      headerExtra={
        <button
          onClick={() => setImportMode(true)}
          className="text-[13px] px-3 py-1 0 text-gray-700 rounded bg-white hover:bg-gray-100"
        >
          {/* Import from Excel */}
        </button>
      }
    />
  );
}
