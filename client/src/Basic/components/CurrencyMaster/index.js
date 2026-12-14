import React from "react";
import {
  useGetCurrencyMasterQuery,
  useGetCurrencyMasterByIdQuery,
  useAddCurrencyMasterMutation,
  useUpdateCurrencyMasterMutation,
  useDeleteCurrencyMasterMutation,
} from "../../../redux/services/CurrencyMasterServices";
import NameCodeMaster from "../CompactMaster/NameCodeMaster";

// Same Currency API hooks as before; only the presentation changed. The list + modal
// now use the shared Machine Master look (NameCodeMaster -> CompactMasterTable / CompactMasterFormModal).
const api = {
  useGetQuery: useGetCurrencyMasterQuery,
  useGetByIdQuery: useGetCurrencyMasterByIdQuery,
  useAddMutation: useAddCurrencyMasterMutation,
  useUpdateMutation: useUpdateCurrencyMasterMutation,
  useDeleteMutation: useDeleteCurrencyMasterMutation,
};

export default function CurrencyMaster() {
  return (
    <NameCodeMaster
      title="Currency Master"
      entity="Currency"
      nameLabel="Currency Name"
      api={api}
      rowDelete
      deleteMessage="Are you sure you want to delete this Currency Master?"
    />
  );
}
