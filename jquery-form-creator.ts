/// <reference types="jquery" preserve="true" />

/**
 * Created by elporfirio on 22/02/17.
 */
declare global {
  interface JQuery<TElement = HTMLElement> {
    jqueryFormCreator(options?: Options): JQuery<TElement> & FormCreator;
  }
}

export interface FieldProperty {
  field: string;
  value: string | boolean | string[];
}

export interface Field {
  type: string;
  form: FieldProperty[];
  _id?: number;
}

export interface Options {
  templatesFolder?: string;
  imagesFolder?: string;
  fields?: readonly Field[];
  onAfterFormRender?: (this: FormCreator) => void;
}

export interface FormCreator {
  init(element: JQuery): void;
  openModal(): void;
  openFieldTypeSelector(): void;
  closeModal(): void;
  getFields(): Field[];
  setFields(fields: readonly Field[]): void;
  getElement(): JQuery | null;
  removeFieldsForm(): void;
}

type Modal = JQuery & {
  modal(
    action: 'show' | 'hide' | 'handleUpdate' | { keyboard: boolean; backdrop: 'static' },
  ): Modal;
};

interface FormState extends FormCreator {
  fields: Field[];
  element: JQuery;
  divModal?: Modal;
  currentFieldType: string | null;
  tempOptions: string[];
  currentFieldToEdit: Field | null;
  newComponent: boolean;
  isEdit: boolean;
  templatesFolder: string;
  imagesFolder: string;
}

export default function register($: JQueryStatic): void {
  $.fn.jqueryFormCreator = function <TElement>(
    this: JQuery<TElement>,
    options?: Options,
  ) {
    const settings = $.extend(
      {
        templatesFolder: '../resources/templates/',
        imagesFolder: '../resources/images/',
        onAfterFormRender: function () {},
      },
      options,
    );

    //properties
    const self = this as JQuery<TElement> & FormState;
    self.fields = [];
    let nextFieldId = 0;

    self.currentFieldType = null;
    self.tempOptions = [];

    //Edicion
    self.currentFieldToEdit = null;

    self.newComponent = true;
    self.isEdit = false;
    self.templatesFolder = settings.templatesFolder.replace(/\/?$/, '/');
    self.imagesFolder = settings.imagesFolder.replace(/\/?$/, '/');
    const ready = $.Deferred<void>();
    let loadingModal = false;
    let fieldTemplateRequest: JQuery.jqXHR | undefined;
    let previewTemplateRequest: JQuery.jqXHR | undefined;
    let formPreviewModal: Modal | undefined;

    //public methods
    /**
     * Inicializa el componente
     */
    self.init = function (element: JQuery) {
      if (!element) {
        throw new Error('jQuery container is required');
      }

      self.element = element;

      _setListeners();
      ready.resolve();
    };

    self.openModal = function () {
      openConfigurationModal();
    };

    self.openFieldTypeSelector = openFieldTypeSelector;

    self.closeModal = function () {
      self.divModal?.modal('hide');
    };

    self.getFields = function () {
      return self.fields;
    };

    self.setFields = function (fields) {
      self.fields = fields.map((field) => ({
        ...field,
        _id: generateTempId(),
        form: field.form.map(({ field, value }) => ({
          field,
          value: Array.isArray(value) ? [...value] : value,
        })),
      }));
      if (ready.state() === 'resolved') {
        cancelChanges();
        _renderFields();
      }
    };

    self.setFields(settings.fields ?? []);

    self.getElement = function () {
      return self.element ?? null;
    };

    self.removeFieldsForm = resetFieldConfiguration;

    function openConfigurationModal(prepare?: () => void) {
      ready.done(function () {
        loadConfigurationModal(function (modal) {
          prepare?.();
          modal.modal('show');
        });
      });
    }

    function loadConfigurationModal(onReady: (modal: Modal) => void) {
      if (self.divModal) {
        onReady(self.divModal);
        return;
      }
      if (loadingModal) return;

      loadingModal = true;
      const templateUrl = new URL(
        self.templatesFolder + 'config-modal-template.html',
        document.baseURI,
      );
      const imagesUrl = new URL(self.imagesFolder, document.baseURI);

      const previewRequest = loadPreviewTemplate().then(
        (template: string) => template,
        () => '',
      );

      $.when($.get(templateUrl.href), previewRequest)
        .always(() => {
          loadingModal = false;
        })
        .done(([result], previewTemplate) => {
          const modal = $(result).filter('.modal') as Modal;
          modal
            .find<HTMLImageElement>('img[data-jfc-image]')
            .each(function () {
              this.src = new URL(this.dataset.jfcImage!, imagesUrl).href;
            });
          const preview = $(previewTemplate).filter('.jfc-preview');
          if (preview.length) {
            modal.find('.form-field-configure')
              .wrap('<div class="row g-4">')
              .addClass('col-lg-7')
              .after(preview);
          }
          modal
            .on('click.formCreator', '.save-changes', saveChanges)
            .on('click.formCreator', '.jfc-show-preview', showPreview)
            .on('click.formCreator', '.cancel-changes', cancelChanges)
            .on('click.formCreator', '.select-type-field', function () {
              renderFieldConfigurationTemplate($(this).data('type'));
            })
            .on('hide.bs.modal', resetFieldConfiguration);
          modal.appendTo(self.element);
          self.divModal = modal.modal({
            keyboard: false,
            backdrop: 'static',
          });
          onReady(self.divModal);
        });
    }

    function loadPreviewTemplate() {
      if (!previewTemplateRequest) {
        const url = new URL(
          self.templatesFolder + 'field-preview-template.html',
          document.baseURI,
        );
        previewTemplateRequest = $.get(url.href);
        previewTemplateRequest.fail(() => {
          previewTemplateRequest = undefined;
        });
      }
      return previewTemplateRequest;
    }

    function openFormPreview() {
      loadPreviewTemplate().done((template: string) => {
        const markup = $(template);
        if (!formPreviewModal) {
          formPreviewModal = markup.filter('.jfc-form-preview-modal') as Modal;
          formPreviewModal.appendTo(self.element);
        }

        const templates = markup.filter('.jfc-preview').find<HTMLTemplateElement>(
          'template[data-preview-type]',
        );
        const fields = formPreviewModal.find('.jfc-form-preview-fields').empty();
        formPreviewModal.find('.jfc-form-preview-empty').prop('hidden', self.fields.length > 0);
        for (const field of self.fields) {
          fields.append($('<div>').append(renderFieldPreview(field, templates)));
        }
        formPreviewModal.modal('show');
      });
    }

    function _renderFields() {
      const tbody = self.element.find('.field-list-table tbody');
      tbody.children('.jfc-field-row').remove();
      tbody.find('.alert-info').parent().show();
      self.fields.forEach((field) => updateFieldList('add', field));
    }

    function removeFieldByFieldId(fieldId: number) {
      self.fields = $.grep(self.fields, function (element) {
        return element._id != fieldId;
      });

      if (self.fields.length == 0) {
        self.element
          .find('.field-list-table')
          .find('tbody')
          .find('.alert-info')
          .parent()
          .show();
      }
    }

    function openFieldTypeSelector() {
      openConfigurationModal(function () {
        resetFieldConfiguration();
        self.element.trigger('showing-type-field');
      });
    }

    function editField(id: number) {
      openConfigurationModal(function () {
        resetFieldConfiguration();
        self.currentFieldToEdit = getFieldconfiguration(id);
        if (!self.currentFieldToEdit) return;
        self.currentFieldType = self.currentFieldToEdit.type;
        renderFieldConfigurationTemplate(self.currentFieldType);
      });
    }

    // private methods
    /**
     * Agrega los eventos a los botones principales de agregar y guardar
     **/
    function _setListeners() {
      const previewButtonSelector = '.jfc-main-actions .preview-form-button';
      self.element
        .off('click.formCreator', previewButtonSelector)
        .on('click.formCreator', previewButtonSelector, openFormPreview);

      const addButtonSelector = '.jfc-main-actions .add-field-button';
      self.element.off('click.formCreator', addButtonSelector);
      self.element.on('click.formCreator', addButtonSelector, function (e) {
          e.preventDefault();
          e.stopPropagation();
          openFieldTypeSelector();
        });

        self.element
          .find('.field-list-table')
          .off()
          .on('click', '.remove-field', function (e) {
            e.preventDefault();
            e.stopPropagation();
            //console.error('eliminando', $(this).data('id'));
            removeFieldByFieldId($(this).data('id'));
            $(this).parents('tr').remove();
          })
          .on('click', '.edit-field', function (e) {
            e.preventDefault();
            e.stopPropagation();
            editField($(this).data('id'));
            //fillFieldEdition($(this).data('id'));
          });

        self.element.on('field-added', function (_, data: Field) {
          data['_id'] = generateTempId();
          self.fields.push(data);
          updateFieldList('add', data);
          self.closeModal();
        });

        self.element.on(
          'field-updated',
          function (
            _,
            data: {
              current: Field;
              updated: Field;
            },
          ) {
            //TODO: find id and update
            _updateFields(data.updated, data.current);
            updateFieldList('update', data.updated, data.current._id);
            self.closeModal();
          },
        );

        /**
         * Actions triggered after render form configuration template
         */
        self.element.off('form-rendered').on('form-rendered', function () {
          if (typeof settings.onAfterFormRender == 'function') {
            settings.onAfterFormRender.call(self);
          }
          if (self.currentFieldToEdit != null) {
            fillFieldConfiguration();
          }
          showFieldConfiguration();
        });


    }

    function _updateFields(updated: Field, current: Field) {
      const id = current._id;
      updated._id = id;

      self.fields = $.map(self.fields, function (field) {
        if (field._id == id) {
          return updated;
        }
        return field;
      });
    }

    function fillFieldConfiguration() {
      const configuration = self.divModal?.find('.form-field-configure');
      if (!configuration) return;

      for (const { field, value } of self.currentFieldToEdit?.form ?? []) {
        if (field === 'options' && Array.isArray(value)) {
          value.forEach((option) => appendDraftOption(configuration, option));
          continue;
        }
        const control = configuration.find<HTMLInputElement>('input, select, textarea')
          .filter((_, input) => input.name === field);
        if (field === 'required') {
          control.prop('checked', String(value) === 'true');
        } else {
          control.val(typeof value === 'boolean' ? String(value) : value);
        }
      }
    }

    function appendDraftOption(configuration: JQuery, value: string) {
      self.tempOptions.push(value);
      configuration.find('.option-table tbody').append(
        $('<tr>').append(
          $('<td>').text(value),
          $('<td>').append(
            $('<button type="button" class="btn btn-danger btn-remove-option">')
              .append(
                $('<i class="fa fa-remove" aria-hidden="true">'),
                document.createTextNode(' remove'),
              ),
          ),
        ),
      );
    }

    /**
     * Show configuration form screen
     */
    function showFieldConfiguration() {
      self.element.find('.select-form-field-type').slideUp();
      self.element.find('.form-field-configure').slideDown();
      const preview = self.divModal?.find('.jfc-preview');
      if (preview?.length) {
        self.divModal?.find('.modal-dialog').addClass('modal-xl');
        preview.prop('hidden', false);
      }
      self.divModal?.modal('handleUpdate');
    }

    function getFieldconfiguration(fieldId: number) {
      const fieldToEdit = $.grep(self.fields, function (element) {
        return element['_id'] === fieldId;
      });

      return fieldToEdit[0];
    }

    function generateTempId() {
      return ++nextFieldId;
    }

    function resetFieldConfiguration() {
      fieldTemplateRequest?.abort();
      fieldTemplateRequest = undefined;
      self.tempOptions = [];
      self.currentFieldType = null;
      self.currentFieldToEdit = null;
      self.divModal?.find('.jfc-preview').prop('hidden', true);
      self.divModal?.find('.jfc-preview-content').empty();
      self.divModal?.find('.modal-dialog').removeClass('modal-xl');
      self.divModal?.find('.save-changes').hide();
      self.divModal?.find('.select-form-field-type').stop(true, true).show();
      self.divModal?.find('.form-field-configure').stop(true, true).empty().hide();
    }

    function cancelChanges() {
      resetFieldConfiguration();
      self.closeModal();
    }

    function collectFieldProperties(form: HTMLFormElement): FieldProperty[] {
      const controls = $(form).find<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >('input, select, textarea');

      return $.map(controls.get(), function (control): FieldProperty | undefined {
        if (
          !control.name ||
          control.name === 'new-option' ||
          $(control).is(':disabled')
        ) {
          return;
        }

        return {
          field: control.name,
          value:
            control instanceof HTMLInputElement && control.type === 'checkbox'
              ? control.checked
              : control.value,
        };
      });
    }

    function readDraft(): { field: Field; form: HTMLFormElement } | undefined {
      const type = self.currentFieldType;
      const form = self.divModal
        ?.find<HTMLFormElement>('.form-field-configure form')
        .get(0);
      if (!type || !form) return;

      const properties = collectFieldProperties(form);
      if (type === 'option-list' || type === 'check-list') {
        const options = self.tempOptions.filter((option) => option.trim());
        properties.push({ field: 'options', value: options });
      }
      return { field: { type, form: properties }, form };
    }

    function showPreview() {
      const draft = readDraft();
      if (!draft) return;
      const panel = self.divModal?.find('.jfc-preview');
      if (!panel) return;
      const templates = panel.find<HTMLTemplateElement>('template[data-preview-type]');
      panel.find('.jfc-preview-content')
        .empty()
        .append(renderFieldPreview(draft.field, templates));
      self.divModal?.modal('handleUpdate');
    }

    function renderFieldPreview(
      { type, form }: Field,
      templates: JQuery<HTMLTemplateElement>,
    ): JQuery {
      const template = templates.filter((_, item) => item.dataset.previewType === type).get(0)
        ?? templates.filter('[data-preview-type="text"]').get(0);
      if (!template) return $();

      const preview = $(template.content.firstElementChild as HTMLElement).clone();
      const textLabel = getFieldValue('textlabel', form);
      const label = textLabel || getFieldValue('fieldname', form) || 'Field label';
      const required = getFieldValue('required', form) === 'true';
      const caption = required ? label + ' *' : label;
      preview.find('[data-preview-label]')
        .addBack('[data-preview-label]')
        .text(type === 'button' ? textLabel || 'Submit' : caption);

      const draftOptions = form.find(({ field }) => field === 'options')?.value;
      const options = Array.isArray(draftOptions) ? draftOptions : [];

      switch (type) {
        case 'text':
          preview.find('textarea').prop('required', required);
          break;
        case 'input-data': {
          const fieldType = getFieldValue('fieldtype', form);
          const validation = getFieldValue('typevalidation', form);
          const inputType = fieldType === 'password' ? 'password' :
            validation === 'email' || validation === 'number' ? validation : 'text';
          const input = preview.find('input')
            .attr({
              type: inputType,
              placeholder: getFieldValue('textplaceholder', form),
            })
            .prop('required', required);
          const pattern = getFieldValue('regularexpression', form);
          if (validation === 'custom' && pattern) input.attr('pattern', pattern);
          break;
        }
        case 'option-list': {
          const select = preview.find('select').prop('required', required);
          if (!options.length) select.find('option').text('No options added');
          options.forEach((option) => select.append(new Option(option, option)));
          break;
        }
        case 'check-list': {
          const optionTemplate = templates.filter('[data-preview-type="check-list-option"]').get(0);
          if (!optionTemplate || !options.length) break;

          preview.find('[data-preview-empty]').remove();
          for (const option of options) {
            const row = $(optionTemplate.content.firstElementChild as HTMLElement).clone();
            row.find('input').val(option);
            row.find('.form-check-label').text(option);
            preview.append(row);
          }
          break;
        }
      }
      return preview;
    }

    function saveChanges(e: JQuery.TriggeredEvent) {
      e.preventDefault();
      e.stopPropagation();

      const draft = readDraft();
      if (!draft) return;

      const { field: changesToSubmit, form } = draft;
      $(form).children('.jfc-configuration-error').remove();
      if (!form.reportValidity()) return;

      const options = changesToSubmit.form.find(({ field }) => field === 'options');
      if (options && Array.isArray(options.value) && options.value.length === 0) {
        $('<div class="alert alert-danger jfc-configuration-error" role="alert">')
          .text('Add at least one option before saving.')
          .prependTo(form);
        return;
      }

      self.tempOptions = [];

      if (self.currentFieldToEdit != null) {
        self.element.trigger('field-updated', {
          current: self.currentFieldToEdit,
          updated: changesToSubmit,
        });
        self.currentFieldToEdit = null;
      } else {
        self.element.trigger('field-added', changesToSubmit);
      }
    }

    function _removeEmptyMessage() {
      self.element
        .find('.field-list-table tbody .alert')
        .parent()
        .hide();
    }

    function updateFieldList(
      update: 'add' | 'update',
      data: Field,
      id?: number,
    ) {
      if (self.fields.length > 0) {
        _removeEmptyMessage();
      }
      const tbody = self.element.find('.field-list-table').find('tbody');

      const fieldId = id ?? data._id;
      const row = $('<tr class="jfc-field-row">');
      row.append($('<td>').text(getFieldValue('fieldname', data.form)));
      row.append(
        $('<td>')
          .text(data.type)
          .append(
            '<br>',
            document.createTextNode(getFieldValue('fieldtype', data.form)),
          ),
      );

      const validation = $('<td>').append(
        $('<span class="badge text-bg-info">').text(
          getFieldValue('typevalidation', data.form),
        ),
        '<br>',
      );
      if (getFieldValue('required', data.form) === 'true') {
        validation.append('<span class="badge text-bg-danger">required</span>');
      }
      row.append(validation);
      row.append(
        $('<td>').append(
          $('<button class="btn btn-info btn-sm edit-field">')
            .attr('data-id', String(fieldId))
            .html('<i class="fa fa-pencil"></i> edit'),
          document.createTextNode(' '),
          $('<button class="btn btn-outline-danger btn-sm remove-field">')
            .attr('data-id', String(fieldId))
            .html('<i class="fa fa-remove"></i> remove'),
        ),
      );

      if (update === 'add') {
        tbody.append(row);
      } else {
        tbody
          .find('button.edit-field[data-id="' + fieldId + '"]')
          .closest('tr')
          .replaceWith(row);
      }
    }

    function getFieldValue(fieldType: string, fieldArray: FieldProperty[]) {
      const objeto = $.grep(fieldArray, function (element) {
        return element.field == fieldType;
      });

      //objeto[0].value
      return objeto[0] !== undefined ? objeto[0].value.toString() : '';
    }

    /**
     * Get and render field configuration template by type, and add events
     * @param type
     */
    function renderFieldConfigurationTemplate(type: string) {
      self.currentFieldType = type;
      fieldTemplateRequest?.abort();
      const configuration = self.element.find('.form-field-configure').empty();
      fieldTemplateRequest = $.get(self.templatesFolder + type + '-template.html')
        .always(() => {
          fieldTemplateRequest = undefined;
        })
        .done((template: string) => {
          configuration.html(template);
          // Special cases
          if (type === 'input-data') {
            const fieldType = configuration.find<HTMLSelectElement>('select[name="fieldtype"]');
            const validation = configuration.find<HTMLSelectElement>('select[name="typevalidation"]');
            const customValidation = configuration.find('.regular-expresion');

            validation.on('change', function () {
              const enabled = !this.disabled && this.value === 'custom';
              customValidation.toggle(enabled).find('input').prop('disabled', !enabled);
            });

            fieldType.on('change', function () {
              validation.prop('disabled', this.value === 'password').triggerHandler('change');
            });
          } else if (type == 'option-list' || type == 'check-list') {
            configuration.find('.option-table').on('click', '.btn-remove-option', function (e) {
              e.preventDefault();
              e.stopPropagation();

              const row = $(this).closest('tr');
              self.tempOptions.splice(row.index(), 1);
              row.remove();
            });

            configuration.find('.add-option').on('click', function () {
              const currentInput = $(this)
                .closest('tr')
                .find<HTMLInputElement>('input');
              const value = currentInput.get(0)?.value.trim() ?? '';
              if (!value) return;

              appendDraftOption(configuration, value);
              currentInput.val('');
              configuration.find('.jfc-configuration-error').remove();
            });
          }
          self.divModal?.find('.save-changes').show();

          //WHEN DONE
          self.element.trigger('form-rendered');
          configuration.find('select[name="fieldtype"]').triggerHandler('change');
        });

      configuration
        .off('click.fieldConfiguration', '.btn-back')
        .on('click.fieldConfiguration', '.btn-back', function (e) {
          e.preventDefault();
          e.stopPropagation();
          openFieldTypeSelector();
        });
    }

    // Attach plugin
    return self.each(function () {
      const container = $(this as HTMLElement);

      const templateUrl = new URL(
        self.templatesFolder + 'form-creator-template.html',
        document.baseURI,
      );

      $.get(templateUrl.href).then((result: string) => {
        container.html(result);
        self.init(container);
      });
    });
  };
}
