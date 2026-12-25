/**
 * Options module to manage the options
 * @returns {{init: init}}
 * @constructor
 */
function Options() {

    var fields = ["token", "path", "committer_name", "committer_email", "repo", "owner"],
        quote_item = ".quote-item",
        saving = false;

    /**
     * Performs the UI bindings
     */
    var bindUI = function () {

        // set value of fields
        chrome.storage.sync.get(fields, function (o) {
            if (chrome.runtime.lastError) {
                $(quote_item).text('Could not load settings from Chrome storage. Please try again.');
                return;
            }
            $.each(fields, function (key, item) {
                if (o[item]) {
                    $('#' + item).val(o[item]);
                }
            });
        });

        $(document).on('click', '.btn-save', function (e) {
            e.preventDefault();

            if (saving) {
                return;
            }
            var values = {};
            $.each(fields, function (key, item) {
                var value = $('#' + item).val().trim();
                if (value) {
                    values[item] = value;
                }
            });

            values.path = values.path || 'README.md';
            saving = true;
            chrome.storage.sync.set(values, function () {
                saving = false;
                if (chrome.runtime.lastError) {
                    $(quote_item).text('Could not save settings to Chrome storage. Please try again.');
                    return;
                }
                if (!$('#path').val().trim()) {
                    $('#path').val(values.path);
                }
                $(quote_item).text('Woohoo! Setting saved.');
            });
            window.scrollTo(0, 0);
        });
    };

    return {

        /**
         * Initializes the options page
         */
        init: function () {
            bindUI();
        }
    };
}

$(function () {
    var options = new Options();
    options.init();
});