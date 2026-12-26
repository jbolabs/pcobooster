import { useState } from "react";

/** The search field under the title, in the same place on all three Songs views. */
export const useViewSearch = (placeholder: string) => {
  const [search, setSearch] = useState("");
  return {
    search: search.trim(),
    searchBar: {
      placeholder,
      hideWhenScrolling: false,
      onChangeText: (event: { nativeEvent: { text: string } }) => {
        setSearch(event.nativeEvent.text);
      },
      onCancelButtonPress: () => {
        setSearch("");
      },
    },
  };
};
